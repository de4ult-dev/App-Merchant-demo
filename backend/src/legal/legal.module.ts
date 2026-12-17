import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { LegalController } from './legal.controller';
import { LegalService } from './legal.service';
import { LegalAcceptance, LegalAcceptanceSchema } from '../schemas/legal-acceptance.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: LegalAcceptance.name, schema: LegalAcceptanceSchema }]),
  ],
  controllers: [LegalController],
  providers: [LegalService],
  exports: [LegalService],
})
export class LegalModule {}
