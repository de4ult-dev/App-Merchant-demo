import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminSupportController, SupportController } from './support.controller';
import { SupportService } from './support.service';
import { SupportMessage, SupportMessageSchema } from '../schemas/support-message.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { ChatsModule } from '../chats/chats.module';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { Message, MessageSchema } from '../schemas/message.schema';

@Module({
  imports: [
    NotificationsModule,
    ChatsModule,
    MongooseModule.forFeature([
      { name: Chat.name, schema: ChatSchema },
      { name: Message.name, schema: MessageSchema },
      { name: SupportMessage.name, schema: SupportMessageSchema },
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  controllers: [SupportController, AdminSupportController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
