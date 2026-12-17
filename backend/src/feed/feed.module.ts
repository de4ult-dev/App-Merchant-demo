import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MongooseModule } from '@nestjs/mongoose';

import { AdminAnnouncementsController, FeedController } from './feed.controller';
import { FeedService } from './feed.service';
import { Announcement, AnnouncementSchema } from './announcement.schema';

@Module({
  imports: [
    NotificationsModule,
    MongooseModule.forFeature([{ name: Announcement.name, schema: AnnouncementSchema }]),
  ],
  controllers: [AdminAnnouncementsController, FeedController],
  providers: [FeedService],
  exports: [FeedService],
})
export class FeedModule {}
