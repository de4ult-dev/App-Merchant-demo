import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { NotificationsController } from './notifications.controller';
import { MarketAlertsService } from './market-alerts.service';
import { PushService } from './push.service';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationSchema } from '../schemas/notification.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { BrandFollow, BrandFollowSchema, ModelFollow, ModelFollowSchema } from '../schemas/follow.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { MarketPost, MarketPostSchema } from '../schemas/market-post.schema';
import { DeviceSession, DeviceSessionSchema } from '../schemas/device-session.schema';
import { User, UserSchema } from '../schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
      { name: MarketPost.name, schema: MarketPostSchema },
      { name: DeviceSession.name, schema: DeviceSessionSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, PushService, MarketAlertsService],
  exports: [NotificationsService, MarketAlertsService],
})
export class NotificationsModule {}
