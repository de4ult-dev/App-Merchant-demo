import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { FeedService } from './feed.service';
import {
  CreateAnnouncementDto,
  FeedQueryDto,
  ListAnnouncementsQueryDto,
  UpdateAnnouncementDto,
} from './dto/announcement.dto';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AppConfig } from '../config/app-config';
import { Base64UploadBody, decodeBase64Upload } from '../storage/base64-upload';
import { UploadedImage } from '../storage/image';

@ApiTags('Admin · announcements')
@ApiBearerAuth()
@Controller('admin/announcements')
@Permissions('announcements')
export class AdminAnnouncementsController {
  constructor(
    private readonly feed: FeedService,
    private readonly config: AppConfig,
  ) {}

  @Post('cover')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  @ApiOperation({
    summary: 'Upload a cover image for an announcement',
    description:
      'Multipart "file" or JSON {data (base64), mimeType, name}. Stored as WebP under cover/; send the returned ' +
      'key as coverKey when writing or editing the announcement. Readable by any signed-in account.',
  })
  cover(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage, @Body() body?: Base64UploadBody) {
    const input = file ?? decodeBase64Upload(body, this.config.storage.maxUploadBytes);
    return this.feed.uploadCover(user.id, input.buffer, input.mimetype);
  }

  @Post()
  @ApiOperation({
    summary: 'Write an announcement (announcements permission)',
    description: 'Saved as a draft until it is published.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAnnouncementDto) {
    return this.feed.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List announcements by status' })
  list(@Query() query: ListAnnouncementsQueryDto) {
    return this.feed.listForAdmin(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit an announcement' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.feed.update(user.id, id, dto);
  }

  @Post(':id/publish')
  @ApiOperation({
    summary: 'Publish it',
    description:
      'Puts it on the feed for its audience and pushes it to the open sockets. Safe to call twice.',
  })
  publish(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.feed.publish(user.id, id);
  }

  @Post(':id/feature')
  @ApiOperation({
    summary: "Put this announcement in the app's header",
    description: 'One at a time: featuring this one clears the flag on every other announcement.',
  })
  feature(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.feed.feature(id);
  }

  @Delete(':id/feature')
  @ApiOperation({ summary: "Take this announcement out of the app's header" })
  unfeature(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.feed.unfeature(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an announcement' })
  remove(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.feed.remove(id);
  }
}

@ApiTags('Feed')
@ApiBearerAuth()
@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  @ApiOperation({
    summary: 'My feed: published announcements for my audience',
    description: 'A buyer sees announcements for all and for users; a merchant sees all and merchants.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.feed.feed(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One published announcement' })
  one(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.feed.getOne(user, id);
  }
}
