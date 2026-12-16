import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { DealsController } from '../deals/deals.controller';
import { DealsService } from '../deals/deals.service';
import { PhoneRequest, PhoneRequestSchema } from '../schemas/phone-request.schema';
import { Offer, OfferSchema } from '../schemas/offer.schema';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { ChatsModule } from '../chats/chats.module';

@Module({
  imports: [
    ChatsModule,
    MongooseModule.forFeature([
      { name: PhoneRequest.name, schema: PhoneRequestSchema },
      { name: Offer.name, schema: OfferSchema },
      { name: Chat.name, schema: ChatSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  controllers: [RequestsController, DealsController],
  providers: [RequestsService, DealsService],
  exports: [RequestsService, DealsService],
})
export class RequestsModule {}
