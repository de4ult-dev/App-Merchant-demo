import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { FollowingController } from './following.controller';
import { FollowingService } from './following.service';
import { BrandFollow, BrandFollowSchema, ModelFollow, ModelFollowSchema } from '../schemas/follow.schema';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { DistributorModule } from '../distributor/distributor.module';

@Module({
  imports: [
    DistributorModule,
    MongooseModule.forFeature([
      { name: ModelFollow.name, schema: ModelFollowSchema },
      { name: BrandFollow.name, schema: BrandFollowSchema },
      { name: PhoneModel.name, schema: PhoneModelSchema },
    ]),
  ],
  controllers: [FollowingController],
  providers: [FollowingService],
  exports: [FollowingService],
})
export class FollowingModule {}
