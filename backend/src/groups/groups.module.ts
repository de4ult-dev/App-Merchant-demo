import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { GroupMessage, GroupMessageSchema } from './group-message.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { User, UserSchema } from '../schemas/user.schema';

@Module({
  imports: [
    NotificationsModule,
    MongooseModule.forFeature([
      { name: GroupMessage.name, schema: GroupMessageSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [GroupsController],
  providers: [GroupsService],
  exports: [GroupsService],
})
export class GroupsModule {}
