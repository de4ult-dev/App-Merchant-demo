import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { MerchantApprovedGuard } from './guards/merchant-approved.guard';
import { SessionEvents } from './session-events';
import { STRICT_LIMIT_KEY } from './decorators/strict-limit.decorator';
import { AppConfig } from '../config/app-config';
import { DeviceSession, DeviceSessionSchema } from '../schemas/device-session.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';

/**
 * Wires authentication and authorisation for the whole app: rate limit, token, role, then
 * admin permission. Handlers never check by hand.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          { name: 'default', ttl: 60_000, limit: config.throttle.perMinute },
          {
            name: 'strict',
            ttl: 60_000,
            limit: config.throttle.otpPerMinute,
            skipIf: (context) => !config.throttle.enabled || !Reflect.getMetadata(STRICT_LIMIT_KEY, context.getHandler()),
          },
        ],
        skipIf: () => !config.throttle.enabled,
      }),
    }),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: DeviceSession.name, schema: DeviceSessionSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    MerchantApprovedGuard,
    SessionEvents,
  ],
  exports: [JwtModule, MongooseModule, MerchantApprovedGuard, SessionEvents],
})
export class SecurityModule {}
