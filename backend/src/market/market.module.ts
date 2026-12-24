import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { MarketController } from './market.controller';
import { MarketService } from './market.service';
import { MarketPost, MarketPostSchema } from '../schemas/market-post.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { ChatsModule } from '../chats/chats.module';
import { DistributorModule } from '../distributor/distributor.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { BrandFollow, BrandFollowSchema, ModelFollow, ModelFollowSchema } from '../schemas/follow.schema';

@Module({
  imports: [
    ChatsModule,
    NotificationsModule,
    DistributorModule,
    MongooseModule.forFeature([
      { name: PhoneModel.name, schema: PhoneModelSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: MarketPost.name, schema: MarketPostSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: User.name, schema: UserSchema },
      { name: Chat.name, schema: ChatSchema },
    ]),
  ],
  controllers: [MarketController],
  providers: [MarketService],
  exports: [MarketService],
})
export class MarketModule {}
