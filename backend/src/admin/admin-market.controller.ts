import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { GroupHistoryQueryDto, SendGroupMessageDto } from '../groups/dto/group.dto';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AdminPostsQueryDto } from './dto/admin-market.dto';

/** The market as admins see it: the room they can moderate, and the offers, read only. */
@ApiTags('Admin · market')
@ApiBearerAuth()
@Controller('admin')
@Permissions('merchant_reviews')
export class AdminMarketController {
  constructor(private readonly admin: AdminService) {}

  @Get('room/messages')
  @ApiOperation({ summary: 'The merchant room, oldest first, each sender with their merchant page id, shop name and status' })
  room(@CurrentUser() user: AuthUser, @Query() query: GroupHistoryQueryDto) {
    return this.admin.roomMessages(user, query);
  }

  @Post('room/messages')
  @ApiOperation({ summary: 'Write in the merchant room as the platform' })
  post(@CurrentUser() user: AuthUser, @Body() dto: SendGroupMessageDto) {
    return this.admin.postRoomMessage(user, dto.body ?? '', dto.attachments, dto.replyTo);
  }

  @Delete('room/messages/:id')
  @ApiOperation({
    summary: 'Remove any message from the room, for everyone',
    description: 'Soft: the message stays in place as a marker, for the sender and for every merchant.',
  })
  remove(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.admin.deleteRoomMessage(user, id);
  }

  @Get('market/posts')
  @ApiOperation({ summary: 'Every offer with its seller; status=all for closed ones too, merchant=<id> for one merchant' })
  posts(@CurrentUser() user: AuthUser, @Query() query: AdminPostsQueryDto) {
    return this.admin.marketPosts(user, query);
  }
}
