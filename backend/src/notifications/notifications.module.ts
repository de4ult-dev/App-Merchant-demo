import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationSchema } from '../schemas/notification.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { BrandFollow, BrandFollowSchema, ModelFollow, ModelFollowSchema } from '../schemas/follow.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { User, UserSchema } from '../schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
