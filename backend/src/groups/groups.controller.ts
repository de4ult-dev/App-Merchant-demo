import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { GroupsService } from './groups.service';
import { GroupHistoryQueryDto, GroupOverviewQueryDto, SendGroupMessageDto } from './dto/group.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Merchant group')
@ApiBearerAuth()
@Controller('groups/merchant')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get('presence')
  @ApiOperation({
    summary: 'Who is in the market room right now',
    description: 'memberCount, onlineCount and the online ids, from the open sockets. Screen 04.',
  })
  presence(@CurrentUser() user: AuthUser) {
    return this.groups.presenceNow(user);
  }

  @Get()
  @ApiOperation({
    summary: 'The global merchant group: members, message count, the last message and whether you can post',
    description: 'unreadCount: messages others sent since this account last read the room, or since `since` when given.',
  })
  overview(@CurrentUser() user: AuthUser, @Query() query: GroupOverviewQueryDto) {
    return this.groups.overview(user, query.since);
  }

  @Post('read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark the room read; its unread count goes to zero' })
  markRead(@CurrentUser() user: AuthUser) {
    return this.groups.markRead(user);
  }

  @Get('messages')
  @ApiOperation({
    summary: 'Group history, oldest first',
    description:
      'Approved merchants read and post. Admins may read it to moderate and cannot post.',
  })
  history(@CurrentUser() user: AuthUser, @Query() query: GroupHistoryQueryDto) {
    return this.groups.history(user, { limit: query.limit ?? 30, before: query.before });
  }

  @Post('messages')
  @ApiOperation({ summary: 'Post in the merchant group (approved merchants only)' })
  send(@CurrentUser() user: AuthUser, @Body() dto: SendGroupMessageDto) {
    return this.groups.send(user, dto.body ?? '', dto.attachments, dto.replyTo);
  }

  @Delete('messages/:id')
  @ApiOperation({
    summary: 'Delete one of my messages from the room',
    description: 'For everyone in the room. Sender only, and the place keeps a marker.',
  })
  deleteMessage(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.groups.deleteMessage(user, id);
  }

  @Get('messages/:id')
  @ApiOperation({ summary: 'One group message' })
  one(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.groups.assertCanRead(user).then(async () => ({
      message: await this.groups.findForCursor(id),
    }));
  }
}
