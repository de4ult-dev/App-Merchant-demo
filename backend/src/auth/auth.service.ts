import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { AppConfig } from '../config/app-config';
import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { DeviceSession, DeviceSessionDocument } from '../schemas/device-session.schema';
import { ADMIN_ROLES, hasPermission, UserRole } from '../common/constants';
import { badRequest, notFound, unauthorized } from '../common/api-error';
import { SessionEvents } from '../common/session-events';
import { sha256 } from '../common/utils/sha256';
import { OtpService, normalizeMobile } from './otp/otp.service';
import { DeviceDto, UpdateMeDto, VerifyOtpDto } from './dto/auth.dto';

export interface PublicUser {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  role: UserRole;
  merchantStatus: string | null;
  permissions: string[];
  createdAt: Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private readonly config: AppConfig,
    private readonly jwt: JwtService,
    private readonly otp: OtpService,
    private readonly sessionEvents: SessionEvents,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(DeviceSession.name)
    private readonly sessions: Model<DeviceSessionDocument>,
  ) {}

  async publicUser(userId: string | Types.ObjectId): Promise<PublicUser> {
    const user = await this.users.findById(userId).lean();
    if (!user) throw unauthorized('USER_NOT_FOUND', 'This account no longer exists');

    let merchantStatus: string | null = null;
    if (user.role === 'merchant') {
      const profile = await this.profiles.findOne({ user: user._id }).select('status').lean();
      merchantStatus = profile?.status ?? null;
    }

    return {
      id: String(user._id),
      name: user.name ?? null,
      mobile: user.mobile,
      email: user.email ?? null,
      role: user.role,
      merchantStatus,
      permissions: user.role === 'admin' ? (user.permissions ?? []) : [],
      createdAt: (user as any).createdAt,
    };
  }

  async requestOtp(mobile: string) {
    return this.otp.request(mobile);
  }

  async verifyOtp(dto: VerifyOtpDto, ip: string | null) {
    const mobile = await this.otp.consume(dto.mobile, dto.code);

    let user = await this.users.findOne({ mobile });
    if (!user) {
      user = await this.users.create({
        mobile,
        name: dto.name?.trim() || null,
        role: 'user',
        permissions: [],
      });
      this.logger.log(`new account created for ${mobile}`);
    } else if (!user.name && dto.name?.trim()) {
      user.name = dto.name.trim();
      await user.save();
    }

    const session = await this.openSession(user, dto.device, ip);
    return this.issueTokens(user, session);
  }

  async refresh(refreshToken: string) {
    let payload: { sub?: string; sid?: string; typ?: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.jwt.refreshSecret,
      });
    } catch (error) {
      if ((error as Error)?.name === 'TokenExpiredError') {
        throw unauthorized('REFRESH_TOKEN_EXPIRED', 'This session expired, please log in again');
      }
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }
    if (payload.typ !== 'refresh' || !payload.sid || !payload.sub) {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }

    const session = await this.sessions
      .findById(payload.sid)
      .select('+refreshTokenHash')
      .exec();
    if (!session || session.revokedAt) {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'This device is signed out');
    }
    if (session.refreshTokenHash !== sha256(refreshToken)) {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }

    const user = await this.users.findById(payload.sub);
    if (!user) throw unauthorized('USER_NOT_FOUND', 'This account no longer exists');

    session.lastActiveAt = new Date();
    return this.issueTokens(user, session);
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      try {
        const payload = await this.jwt.verifyAsync(refreshToken, {
          secret: this.config.jwt.refreshSecret,
        });
        if (payload.sid) {
          await this.sessions.updateOne(
            { _id: payload.sid, user: userId },
            { $set: { revokedAt: new Date() } },
          );
          this.sessionEvents.revoked(userId, String(payload.sid));
        }
      } catch {
        // An unreadable token still leaves the caller signed out on this device.
      }
      return { revoked: true };
    }
    await this.sessions.updateMany(
      { user: userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    this.sessionEvents.revoked(userId);
    return { revoked: true };
  }

  async me(userId: string) {
    const user = await this.publicUser(userId);
    return {
      user,
      permissions: {
        canTrade: user.role === 'merchant' && user.merchantStatus === 'approved',
        canPostRequests: user.role === 'user',
        canReviewMerchants: hasPermission(
          { role: user.role, permissions: user.permissions },
          'merchant_reviews',
        ),
        canManagePrices: hasPermission(
          { role: user.role, permissions: user.permissions },
          'prices',
        ),
        canManageAnnouncements: hasPermission(
          { role: user.role, permissions: user.permissions },
          'announcements',
        ),
        canManageAdmins: user.role === 'super_admin',
        adminPermissions: user.role === 'admin' ? user.permissions : [],
      },
    };
  }

  async updateMe(userId: string, dto: UpdateMeDto) {
    const update: Record<string, unknown> = {};
    if (dto.name !== undefined) update.name = dto.name;
    if (dto.email !== undefined) update.email = dto.email ? dto.email.toLowerCase() : null;
    if (Object.keys(update).length === 0) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: 'body', message: 'send at least one field to update' },
      ]);
    }
    await this.users.updateOne({ _id: userId }, { $set: update });
    return { user: await this.publicUser(userId) };
  }

  async listDevices(userId: string, currentDeviceId?: string) {
    const sessions = await this.sessions
      .find({ user: userId, revokedAt: null })
      .sort({ lastActiveAt: -1, createdAt: -1 })
      .lean();
    return {
      count: sessions.length,
      devices: sessions.map((session) => ({
        deviceId: session.deviceId,
        label: session.label ?? null,
        platform: session.platform,
        hasPushToken: Boolean(session.pushToken),
        lastActiveAt: session.lastActiveAt ?? null,
        createdAt: (session as any).createdAt,
        current: currentDeviceId ? session.deviceId === currentDeviceId : false,
      })),
    };
  }

  async revokeDevice(userId: string, deviceId: string) {
    const session = await this.sessions.findOneAndUpdate(
      { user: userId, deviceId },
      { $set: { revokedAt: new Date() } },
    );
    if (!session) {
      throw notFound('DEVICE_NOT_FOUND', 'No signed-in device with this id');
    }
    this.sessionEvents.revoked(userId, String(session._id));
    return { revoked: true, deviceId };
  }

  async registerPushToken(userId: string, deviceId: string, pushToken: string | null) {
    const result = await this.sessions.updateOne(
      { user: userId, deviceId },
      { $set: { pushToken } },
    );
    if (result.matchedCount === 0) {
      throw notFound('DEVICE_NOT_FOUND', 'No signed-in device with this id');
    }
    // A phone belongs to whoever signed in on it last: nobody else's notifications may reach it.
    if (pushToken) {
      await this.sessions.updateMany({ pushToken, $nor: [{ user: userId, deviceId }] }, { $set: { pushToken: null } });
    }
    // Tells the app whether this server really pushes, or the app must ring by itself.
    return { updated: true, deviceId, push: this.config.firebase !== null };
  }

  // --- internals ---

  private async openSession(
    user: UserDocument,
    device: DeviceDto | undefined,
    ip: string | null,
  ): Promise<DeviceSessionDocument> {
    const deviceId = device?.deviceId?.trim() || 'default';
    const session = await this.sessions.findOneAndUpdate(
      { user: user._id, deviceId },
      {
        $set: {
          label: device?.label ?? null,
          platform: device?.platform ?? 'unknown',
          pushToken: device?.pushToken ?? null,
          lastActiveAt: new Date(),
          revokedAt: null,
          ip,
          refreshTokenHash: 'pending',
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    return session;
  }

  private async issueTokens(user: UserDocument, session: DeviceSessionDocument) {
    const accessToken = await this.jwt.signAsync(
      { sub: String(user._id), sid: String(session._id), role: user.role, typ: 'access' },
      { secret: this.config.jwt.accessSecret, expiresIn: this.config.jwt.accessTtl as unknown as number },
    );
    const isAdmin = ADMIN_ROLES.includes(user.role as UserRole);
    const refreshTtl = isAdmin ? this.config.jwt.adminRefreshTtl : this.config.jwt.refreshTtl;
    const refreshToken = await this.jwt.signAsync(
      { sub: String(user._id), sid: String(session._id), typ: 'refresh', jti: randomUUID() },
      { secret: this.config.jwt.refreshSecret, expiresIn: refreshTtl as unknown as number },
    );

    session.refreshTokenHash = sha256(refreshToken);
    session.lastActiveAt = new Date();
    await session.save();

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.jwt.accessTtl,
      refreshExpiresIn: refreshTtl,
      user: await this.publicUser(user._id),
    };
  }
}
