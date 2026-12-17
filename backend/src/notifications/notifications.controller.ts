import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { NotificationsService } from './notifications.service';
import { NotificationsQueryDto, ReadAllDto } from './dto/notification.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'My notifications, newest first',
    description:
      'Filter by category or unreadOnly. The response carries unread counts per ' +
      'category for the badges the design puts on the tabs. Screen 19.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: NotificationsQueryDto) {
    return this.notifications.list(user, query);
  }

  @Get('counts')
  @ApiOperation({ summary: 'Unread counts per category and the badge total' })
  counts(@CurrentUser() user: AuthUser) {
    return this.notifications.counts(user);
  }

  @Post(':id/read')
  @ApiOperation({ summary: 'Mark one notification read; safe to call twice' })
  read(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.notifications.markRead(user, id);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark everything read, or one category' })
  readAll(@CurrentUser() user: AuthUser, @Body() dto: ReadAllDto) {
    return this.notifications.markAllRead(user, dto.category);
  }
}
