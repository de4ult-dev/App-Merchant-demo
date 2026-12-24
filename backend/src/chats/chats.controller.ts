import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ChatsService } from './chats.service';
import { DeleteMessageDto, HistoryQueryDto, SendMessageDto, ToggleDto } from './dto/chat.dto';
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

  @Delete(':id')
  @ApiOperation({
    summary: 'Take this chat off my list',
    description:
      'My side only. The other person keeps their copy and their history; a new message brings it back to both of us.',
  })
  hide(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.chats.hideForUser(user.id, id);
  }

  @Patch(':id/pin')
  @ApiOperation({ summary: 'Pin this chat to the top of my list, or unpin it' })
  pin(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ToggleDto,
  ) {
    return this.chats.setPinned(user.id, id, dto?.value !== false);
  }

  @Patch(':id/mute')
  @ApiOperation({ summary: 'Mute this chat: messages arrive, alerts do not' })
  mute(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ToggleDto,
  ) {
    return this.chats.setMuted(user.id, id, dto?.value !== false);
  }

  @Delete(':id/messages/:messageId')
  @ApiOperation({
    summary: 'Delete one of my own messages',
    description:
      'forEveryone false (the default) removes it from my copy; true clears it for both and leaves a marker in the thread.',
  })
  deleteMessage(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Param('messageId', new ParseObjectIdPipe('messageId')) messageId: string,
    @Body() dto: DeleteMessageDto,
  ) {
    return this.chats.deleteMessage(user.id, id, messageId, { forEveryone: dto?.forEveryone });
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
