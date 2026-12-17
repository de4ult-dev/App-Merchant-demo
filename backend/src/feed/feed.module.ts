import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminAnnouncementsController, FeedController } from './feed.controller';
import { FeedService } from './feed.service';
import { Announcement, AnnouncementSchema } from './announcement.schema';
import { CatalogModule } from '../catalog/catalog.module';
import { DistributorModule } from '../distributor/distributor.module';

@Module({
  imports: [
    CatalogModule,
    DistributorModule,
    NotificationsModule,
    MongooseModule.forFeature([{ name: Announcement.name, schema: AnnouncementSchema }]),
  ],
  controllers: [AdminAnnouncementsController, FeedController],
  providers: [FeedService],
  exports: [FeedService],
})
export class FeedModule {}
