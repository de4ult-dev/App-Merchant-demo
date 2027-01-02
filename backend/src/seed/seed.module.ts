import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { SeedService } from './seed.service';
import { DemoMarketService } from './demo/demo-market.service';
import { DemoSeedOnce } from './demo/demo-seed-once';
import { DemoSeedService } from './demo/demo-seed.service';
import { EnsureSuperAdmin } from './ensure-super-admin';
import { EnsureMobileHashes } from './ensure-mobile-hashes';
import { RequestsModule } from '../requests/requests.module';
import { ChatsModule } from '../chats/chats.module';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { PhoneRequest, PhoneRequestSchema } from '../schemas/phone-request.schema';
import { Offer, OfferSchema } from '../schemas/offer.schema';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { ChatRead, ChatReadSchema } from '../schemas/chat-read.schema';
import { Message, MessageSchema } from '../schemas/message.schema';
import { DeviceSession, DeviceSessionSchema } from '../schemas/device-session.schema';
import { OtpCode, OtpCodeSchema } from '../schemas/otp-code.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { DistributorPrice, DistributorPriceSchema } from '../distributor/distributor-price.schema';
import { PriceSnapshot, PriceSnapshotSchema } from '../distributor/price-snapshot.schema';
import { MarketPost, MarketPostSchema } from '../schemas/market-post.schema';
import { Announcement, AnnouncementSchema } from '../feed/announcement.schema';
import { SavedItem, SavedItemSchema } from '../schemas/saved-item.schema';
import { BrandFollow, BrandFollowSchema, ModelFollow, ModelFollowSchema } from '../schemas/follow.schema';
import { Notification, NotificationSchema } from '../schemas/notification.schema';
import { SupportMessage, SupportMessageSchema } from '../schemas/support-message.schema';
import { LegalAcceptance, LegalAcceptanceSchema } from '../schemas/legal-acceptance.schema';
import { GroupMessage, GroupMessageSchema } from '../groups/group-message.schema';

@Module({
  imports: [
    RequestsModule,
    ChatsModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: PhoneRequest.name, schema: PhoneRequestSchema },
      { name: Offer.name, schema: OfferSchema },
      { name: Chat.name, schema: ChatSchema },
      { name: ChatRead.name, schema: ChatReadSchema },
      { name: Message.name, schema: MessageSchema },
      { name: DeviceSession.name, schema: DeviceSessionSchema },
      { name: OtpCode.name, schema: OtpCodeSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
      { name: DistributorPrice.name, schema: DistributorPriceSchema },
      { name: PriceSnapshot.name, schema: PriceSnapshotSchema },
      { name: MarketPost.name, schema: MarketPostSchema },
      { name: Announcement.name, schema: AnnouncementSchema },
      { name: SavedItem.name, schema: SavedItemSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: SupportMessage.name, schema: SupportMessageSchema },
      { name: LegalAcceptance.name, schema: LegalAcceptanceSchema },
      { name: GroupMessage.name, schema: GroupMessageSchema },
    ]),
  ],
  providers: [EnsureMobileHashes, SeedService, DemoSeedService, DemoMarketService, DemoSeedOnce, EnsureSuperAdmin],
  exports: [SeedService, DemoSeedService, DemoMarketService, DemoSeedOnce, EnsureSuperAdmin, EnsureMobileHashes],
})
export class SeedModule {}
