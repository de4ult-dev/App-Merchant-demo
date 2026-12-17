import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';
import { RequestsModule } from '../requests/requests.module';
import { Offer, OfferSchema } from '../schemas/offer.schema';
import { PhoneRequest, PhoneRequestSchema } from '../schemas/phone-request.schema';

@Module({
  imports: [
    NotificationsModule,
    RequestsModule,
    MongooseModule.forFeature([
      { name: Offer.name, schema: OfferSchema },
      { name: PhoneRequest.name, schema: PhoneRequestSchema },
    ]),
  ],
  controllers: [OffersController],
  providers: [OffersService],
})
export class OffersModule {}
