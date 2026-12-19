import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ChatsService } from './chats.service';
import { HistoryQueryDto, SendMessageDto } from './dto/chat.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Chats')
@ApiBearerAuth()
@Controller('chats')
export class ChatsController {
  constructor(private readonly chats: ChatsService) {}

  @Get()
  @ApiOperation({ summary: 'My chats, newest activity first' })
  list(@CurrentUser() user: AuthUser) {
    return this.chats.listForUser(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One chat (participants only)' })
  get(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.chats.getOne(user.id, id);
  }

  @Post(':id/read')
  @ApiOperation({
    summary: 'Mark a chat read; the unread badge for it goes to zero',
    description: 'Safe to call twice. Screen 06.',
  })
  markRead(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.chats.markRead(user.id, id);
  }

  @Get(':id/messages')
  @ApiOperation({
    summary: 'Message history, oldest first',
    description: 'hasMore tells you whether older messages exist; pass the oldest id as before.',
  })
  history(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.chats.history(user.id, id, { limit: query.limit ?? 30, before: query.before });
  }

  @Post(':id/messages')
  @ApiOperation({
    summary: 'Send a message over REST',
    description:
      'Text, images, or both. Saved and pushed to the socket room, exactly like a socket message.',
  })
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chats
      .send(id, user.id, dto.body ?? '', dto.attachments, dto.replyTo)
      .then((result) => result.payload);
  }
}
