import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminService } from './admin.service';
import { AdminMerchantsController, AdminStatsController } from './admin-merchants.controller';
import { AdminsController } from './admins.controller';
import { MerchantsModule } from '../merchants/merchants.module';
import { User, UserSchema } from '../schemas/user.schema';
import { GroupsModule } from '../groups/groups.module';
import { MarketModule } from '../market/market.module';
import { DistributorModule } from '../distributor/distributor.module';
import { SupportModule } from '../support/support.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AdminMarketController } from './admin-market.controller';

@Module({
  imports: [
    NotificationsModule,
    MerchantsModule,
    GroupsModule,
    MarketModule,
    DistributorModule,
    SupportModule,
    CatalogModule,
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  controllers: [AdminMerchantsController, AdminStatsController, AdminsController, AdminMarketController],
  providers: [AdminService],
})
export class AdminModule {}
