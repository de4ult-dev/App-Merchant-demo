import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { MerchantsController } from './merchants.controller';
import { MerchantsService } from './merchants.service';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { SavedItem, SavedItemSchema } from '../schemas/saved-item.schema';
import { ModelFollow, ModelFollowSchema, BrandFollow, BrandFollowSchema } from '../schemas/follow.schema';
import { MarketPost, MarketPostSchema } from '../schemas/market-post.schema';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { Notification, NotificationSchema } from '../schemas/notification.schema';
import { AppConfig } from '../config/app-config';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: User.name, schema: UserSchema },
      { name: SavedItem.name, schema: SavedItemSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: MarketPost.name, schema: MarketPostSchema },
      { name: Chat.name, schema: ChatSchema },
      { name: Notification.name, schema: NotificationSchema },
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
