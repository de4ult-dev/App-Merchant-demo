import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminCatalogController, CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { PhoneModel, PhoneModelSchema } from './phone-model.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: PhoneModel.name, schema: PhoneModelSchema }])],
  controllers: [CatalogController, AdminCatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
