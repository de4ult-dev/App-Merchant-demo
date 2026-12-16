import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { MerchantsController } from './merchants.controller';
import { MerchantsService } from './merchants.service';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { AppConfig } from '../config/app-config';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: User.name, schema: UserSchema },
    ]),
    MulterModule.registerAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        storage: memoryStorage(),
        limits: { fileSize: config.storage.maxUploadBytes, files: 1 },
      }),
    }),
  ],
  controllers: [MerchantsController],
  providers: [MerchantsService],
  exports: [MerchantsService],
})
export class MerchantsModule {}
