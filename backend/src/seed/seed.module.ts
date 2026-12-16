import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { SeedService } from './seed.service';
import { EnsureSuperAdmin } from './ensure-super-admin';
import { RequestsModule } from '../requests/requests.module';
import { ChatsModule } from '../chats/chats.module';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { PhoneRequest, PhoneRequestSchema } from '../schemas/phone-request.schema';
import { Offer, OfferSchema } from '../schemas/offer.schema';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { Message, MessageSchema } from '../schemas/message.schema';
import { DeviceSession, DeviceSessionSchema } from '../schemas/device-session.schema';
import { OtpCode, OtpCodeSchema } from '../schemas/otp-code.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { DistributorPrice, DistributorPriceSchema } from '../distributor/distributor-price.schema';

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
      { name: Message.name, schema: MessageSchema },
      { name: DeviceSession.name, schema: DeviceSessionSchema },
      { name: OtpCode.name, schema: OtpCodeSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
      { name: DistributorPrice.name, schema: DistributorPriceSchema },
    ]),
  ],
  providers: [SeedService, EnsureSuperAdmin],
  exports: [SeedService, EnsureSuperAdmin],
})
export class SeedModule {}
