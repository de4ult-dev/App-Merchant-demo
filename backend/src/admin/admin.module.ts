import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminService } from './admin.service';
import { AdminMerchantsController, AdminStatsController } from './admin-merchants.controller';
import { AdminsController } from './admins.controller';
import { MerchantsModule } from '../merchants/merchants.module';
import { User, UserSchema } from '../schemas/user.schema';

@Module({
  imports: [
    NotificationsModule,MerchantsModule, MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  controllers: [AdminMerchantsController, AdminStatsController, AdminsController],
  providers: [AdminService],
})
export class AdminModule {}
