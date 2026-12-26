import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { AppConfig } from '../../config/app-config';
import { DeviceSession, DeviceSessionDocument } from '../../schemas/device-session.schema';
import { User, UserDocument } from '../../schemas/user.schema';
import { unauthorized } from '../api-error';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

const ACTIVITY_WRITE_INTERVAL_MS = 60_000;

/**
 * Every request needs `Authorization: Bearer <access token>`, unless the route is @Public().
 * The user and the device session are re-read on each request, so a suspension or a sign-out
 * takes effect on the next call instead of when the token expires.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(DeviceSession.name) private readonly sessions: Model<DeviceSessionDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const header: string = request.headers?.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (!token || scheme?.toLowerCase() !== 'bearer') {
      throw unauthorized('MISSING_TOKEN', 'Missing Authorization: Bearer <token> header');
    }

    let payload: { sub?: string; sid?: string; typ?: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.config.jwt.accessSecret });
    } catch (error) {
      if ((error as Error)?.name === 'TokenExpiredError') {
        throw unauthorized('TOKEN_EXPIRED', 'This session expired, please log in again');
      }
      throw unauthorized('INVALID_TOKEN', 'Invalid authentication token');
    }

    if (payload.typ !== 'access' || !payload.sub || !payload.sid) {
      throw unauthorized('INVALID_TOKEN', 'Invalid authentication token');
    }

    const [user, session] = await Promise.all([
      this.users.findById(payload.sub).lean(),
      this.sessions.findOne({ _id: payload.sid, user: payload.sub }).select('revokedAt').lean(),
    ]);
    if (!session || session.revokedAt) {
      throw unauthorized('SESSION_REVOKED', 'This device is signed out');
    }
    if (!user) throw unauthorized('USER_NOT_FOUND', 'This account no longer exists');

    request.user = {
      id: String(user._id),
      role: user.role,
      permissions: user.permissions ?? [],
      name: user.name ?? null,
      mobile: user.mobile,
      email: user.email ?? null,
    };

    const lastActive = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (Date.now() - lastActive > ACTIVITY_WRITE_INTERVAL_MS) {
      void this.users
        .updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date() } })
        .catch(() => undefined);
    }

    return true;
  }
}
