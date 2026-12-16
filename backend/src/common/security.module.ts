import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { MerchantApprovedGuard } from './guards/merchant-approved.guard';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';

/**
 * One place that wires authentication and authorisation for the whole app:
 * token first, then the role, then the admin permission. Handlers never check by hand.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    MerchantApprovedGuard,
  ],
  exports: [JwtModule, MongooseModule, MerchantApprovedGuard],
})
export class SecurityModule {}
