import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { ChatGateway } from './chat.gateway';
import { ChatsModule } from '../chats/chats.module';
import { GroupsModule } from '../groups/groups.module';
import { FeedModule } from '../feed/feed.module';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';

@Module({
  imports: [
    NotificationsModule,
    ChatsModule,
    GroupsModule,
    FeedModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  providers: [ChatGateway],
})
export class RealtimeModule {}
