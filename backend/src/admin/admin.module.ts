import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminService } from './admin.service';
import { AdminMerchantsController, AdminStatsController } from './admin-merchants.controller';
import { AdminsController } from './admins.controller';
import { MerchantsModule } from '../merchants/merchants.module';
import { User, UserSchema } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { GroupsModule } from '../groups/groups.module';
import { MarketModule } from '../market/market.module';
import { DistributorModule } from '../distributor/distributor.module';
import { AdminMarketController } from './admin-market.controller';

@Module({
  imports: [
    NotificationsModule,
    MerchantsModule,
    GroupsModule,
    MarketModule,
    DistributorModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
    ]),
  ],
  controllers: [AdminMerchantsController, AdminStatsController, AdminsController, AdminMarketController],
  providers: [AdminService],
})
export class AdminModule {}
