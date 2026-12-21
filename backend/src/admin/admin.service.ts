import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { MerchantsService } from '../merchants/merchants.service';
import { badRequest, conflict, FieldIssue, notFound } from '../common/api-error';
import { normalizeMobile } from '../auth/otp/otp.service';
import { hasPermission } from '../common/constants';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { CreateAdminDto, ListMerchantsQueryDto } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly merchants: MerchantsService,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {}

  // --- merchant review ---

  listMerchants(query: ListMerchantsQueryDto) {
    return this.merchants.listForAdmin({
      status: query.status,
      q: query.q,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });
  }

  stats(user: AuthUser) {
    return this.merchants.statsForAdmin(hasPermission(user, 'merchant_reviews'));
  }

  getMerchant(id: string) {
    return this.merchants.getForAdmin(id);
  }

  /**
   * Two things are conditions for approval, because they are what the client agreed to
   * check before an account may trade: the commercial registry number, and the photo of
   * the registry the admin matches it against. Every other profile field stays optional.
   */
  async approve(id: string, adminId: string) {
    const profile = await this.merchants.findForAdmin(id);
    if (profile.status === 'approved') {
      return { alreadyApproved: true, merchant: (await this.merchants.getForAdmin(id)).merchant };
    }
    if (profile.status === 'suspended') {
      throw conflict(
        'MERCHANT_SUSPENDED',
        'This merchant is suspended. Reinstate the account instead of approving it again',
      );
    }

    const missing = this.missingApprovalRequirements(profile);
    if (missing.length) {
      const labels = missing.map((issue) =>
        issue.field === 'commercialRegistryNumber'
          ? 'the commercial registry number'
          : issue.field === 'registryPhoto'
            ? 'the commercial registry photo'
            : 'a national ID photo',
      );
      throw badRequest(
        'MERCHANT_PROFILE_INCOMPLETE',
        `Approval needs ${labels.join(' and ')} before this account can trade`,
        missing,
      );
    }

    const result = await this.merchants.setStatus(id, adminId, 'approved', null);
    return { alreadyApproved: false, ...result };
  }

  /**
   * What approval needs is one identity document, whichever the merchant supplied: the
   * commercial registry (number and photo) for a shop, or a national ID photo for a
   * merchant who trades without one. Nothing about the shop itself is required, so a
   * shop-less merchant is approved on the same footing.
   */
  private missingApprovalRequirements(profile: {
    commercialRegistryNumber?: string | null;
    registryPhotoKey?: string | null;
    nationalIdPhotoKey?: string | null;
  }): FieldIssue[] {
    const hasRegistry =
      Boolean((profile.commercialRegistryNumber ?? '').trim()) && Boolean(profile.registryPhotoKey);
    if (hasRegistry || profile.nationalIdPhotoKey) return [];

    const missing: FieldIssue[] = [];
    if (!(profile.commercialRegistryNumber ?? '').trim()) {
      missing.push({
        field: 'commercialRegistryNumber',
        message: 'the merchant has not entered the commercial registry number yet',
      });
    }
    if (!profile.registryPhotoKey) {
      missing.push({
        field: 'registryPhoto',
        message: 'the merchant has not uploaded the commercial registry photo yet',
      });
    }
    missing.push({
      field: 'nationalIdPhoto',
      message:
        'a merchant without a shop is reviewed on a national ID photo, and this one has not uploaded it yet',
    });
    return missing;
  }

  async reject(id: string, adminId: string, reason: string) {
    await this.merchants.findForAdmin(id);
    return this.merchants.setStatus(id, adminId, 'rejected', reason);
  }

  async suspend(id: string, adminId: string, reason: string) {
    const profile = await this.merchants.findForAdmin(id);
    if (profile.status !== 'approved') {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `Only an approved merchant can be suspended; this one is ${String(profile.status).replace('_', ' ')}`,
      );
    }
    return this.merchants.setStatus(id, adminId, 'suspended', reason);
  }

  async reinstate(id: string, adminId: string) {
    const profile = await this.merchants.findForAdmin(id);
    if (profile.status !== 'suspended') {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `Only a suspended merchant can be reinstated; this one is ${String(profile.status).replace('_', ' ')}`,
      );
    }
    return this.merchants.setStatus(id, adminId, 'approved', null);
  }

  // --- admins and their permissions (super admin only) ---

  async listAdmins() {
    const admins = await this.users
      .find({ role: { $in: ['admin', 'super_admin'] } })
      .sort({ createdAt: 1 })
      .lean();
    return {
      count: admins.length,
      admins: admins.map((admin) => ({
        id: String(admin._id),
        name: admin.name ?? null,
        mobile: admin.mobile,
        role: admin.role,
        permissions: admin.role === 'super_admin' ? [...['prices', 'announcements', 'merchant_reviews']] : admin.permissions ?? [],
        createdAt: (admin as any).createdAt,
      })),
    };
  }

  async createAdmin(dto: CreateAdminDto) {
    const mobile = normalizeMobile(dto.mobile);
    let user = await this.users.findOne({ mobile });

    if (user && (user.role === 'admin' || user.role === 'super_admin')) {
      throw conflict('ADMIN_EXISTS', 'This mobile number already belongs to an admin');
    }

    if (!user) {
      user = await this.users.create({
        mobile,
        name: dto.name?.trim() || null,
        role: 'admin',
        permissions: dto.permissions,
      });
    } else {
      user.role = 'admin';
      user.permissions = dto.permissions as any;
      if (dto.name?.trim()) user.name = dto.name.trim();
      await user.save();
    }

    return {
      admin: {
        id: String(user._id),
        name: user.name ?? null,
        mobile: user.mobile,
        role: user.role,
        permissions: user.permissions,
      },
    };
  }

  async updateAdminPermissions(id: string, permissions: string[]) {
    const user = await this.users.findById(id);
    if (!user) throw notFound('USER_NOT_FOUND', 'No user with this id');
    if (user.role === 'super_admin') {
      throw badRequest('CANNOT_CHANGE_SUPER_ADMIN', 'A super admin already holds every permission');
    }
    if (user.role !== 'admin') {
      throw badRequest('NOT_AN_ADMIN', 'This account is not an admin');
    }
    user.permissions = permissions as any;
    await user.save();
    return {
      admin: {
        id: String(user._id),
        name: user.name ?? null,
        mobile: user.mobile,
        role: user.role,
        permissions: user.permissions,
      },
    };
  }
}
