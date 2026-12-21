import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import {
  AdminDistributorController,
  AdminPricesController,
  DistributorController,
  MarketPricesController,
} from './distributor.controller';
import { DistributorService } from './distributor.service';
import { DistributorPrice, DistributorPriceSchema } from './distributor-price.schema';
import { PriceSnapshot, PriceSnapshotSchema } from './price-snapshot.schema';
import { CatalogModule } from '../catalog/catalog.module';
import { User, UserSchema } from '../schemas/user.schema';

@Module({
  imports: [
    NotificationsModule,
    CatalogModule,
    MongooseModule.forFeature([
      { name: DistributorPrice.name, schema: DistributorPriceSchema },
      { name: PriceSnapshot.name, schema: PriceSnapshotSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [DistributorController, AdminDistributorController, AdminPricesController, MarketPricesController],
  providers: [DistributorService],
  exports: [DistributorService],
})
export class DistributorModule {}
