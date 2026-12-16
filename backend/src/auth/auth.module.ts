import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OtpService } from './otp/otp.service';
import { OTP_SENDER } from './otp/otp-sender.interface';
import { LogOtpSender } from './otp/log-otp-sender';
import { SmsOtpSender } from './otp/sms-otp-sender';
import { AppConfig } from '../config/app-config';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { DeviceSession, DeviceSessionSchema } from '../schemas/device-session.schema';
import { OtpCode, OtpCodeSchema } from '../schemas/otp-code.schema';

@Module({
  imports: [
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: DeviceSession.name, schema: DeviceSessionSchema },
      { name: OtpCode.name, schema: OtpCodeSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    LogOtpSender,
    SmsOtpSender,
    {
      provide: OTP_SENDER,
      inject: [AppConfig, LogOtpSender, SmsOtpSender],
      useFactory: (config: AppConfig, log: LogOtpSender, sms: SmsOtpSender) =>
        config.otp.sender === 'sms' ? sms : log,
    },
  ],
  exports: [AuthService, OtpService],
})
export class AuthModule {}
