import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { forbidden, unauthorized } from '../api-error';
import { AuthUser } from '../decorators/current-user.decorator';
import { MerchantProfile, MerchantProfileDocument } from '../../schemas/merchant-profile.schema';

/**
 * Merchant-only routes that need a live approved account. Reads the profile on every
 * request so a rejection or suspension blocks the next action, not the next token.
 */
@Injectable()
export class MerchantApprovedGuard implements CanActivate {
  constructor(
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;
    if (!user) throw unauthorized('MISSING_TOKEN', 'Authentication required');
    if (user.role !== 'merchant') {
      throw forbidden('FORBIDDEN_ROLE', 'This endpoint is only available to merchants');
    }

    const profile = await this.profiles.findOne({ user: user.id }).lean();
    if (!profile) {
      throw forbidden('MERCHANT_PROFILE_MISSING', 'Complete your shop profile before trading');
    }
    if (profile.status !== 'approved') {
      const label = String(profile.status).replace('_', ' ');
      const reason = profile.statusReason ? ` Reason: ${profile.statusReason}` : '';
      throw forbidden(
        'MERCHANT_NOT_APPROVED',
        `Your merchant account is ${label} and cannot trade yet.${reason}`,
      );
    }

    request.merchantId = String(profile._id);
    request.merchantStatus = profile.status;
    return true;
  }
}
