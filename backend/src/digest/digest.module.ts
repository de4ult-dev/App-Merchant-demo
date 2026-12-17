import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DigestService } from './digest.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { DistributorModule } from '../distributor/distributor.module';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import {
  BrandFollow,
  BrandFollowSchema,
  ModelFollow,
  ModelFollowSchema,
} from '../schemas/follow.schema';
import { Notification, NotificationSchema } from '../schemas/notification.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';

/**
 * The morning summary job. It sits in its own module because it reads both the price
 * side (the distributor) and the telling side (notifications), and neither of those
 * should have to know about the other.
 */
@Module({
  imports: [
    NotificationsModule,
    DistributorModule,
    MongooseModule.forFeature([
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
    ]),
  ],
  providers: [DigestService],
  exports: [DigestService],
})
export class DigestModule {}
