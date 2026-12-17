import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { SavedController } from './saved.controller';
import { SavedService } from './saved.service';
import { SavedItem, SavedItemSchema } from '../schemas/saved-item.schema';
import { Offer, OfferSchema } from '../schemas/offer.schema';
import { PhoneRequest, PhoneRequestSchema } from '../schemas/phone-request.schema';
import { Announcement, AnnouncementSchema } from '../feed/announcement.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SavedItem.name, schema: SavedItemSchema },
      { name: Offer.name, schema: OfferSchema },
      { name: PhoneRequest.name, schema: PhoneRequestSchema },
      { name: Announcement.name, schema: AnnouncementSchema },
    ]),
  ],
  controllers: [SavedController],
  providers: [SavedService],
  exports: [SavedService],
})
export class SavedModule {}
