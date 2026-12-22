import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { ChatsModule } from '../chats/chats.module';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';

@Module({
  imports: [
    ChatsModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  controllers: [ContactsController],
  providers: [ContactsService],
})
export class ContactsModule {}
