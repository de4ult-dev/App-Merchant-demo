import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsMongoId, IsOptional, IsString, Length, MaxLength } from 'class-validator';

import { SupportService } from './support.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

export class SupportBodyDto {
  @ApiPropertyOptional({ example: 'مش لاقي عرضي في السوق', description: 'Empty is allowed when the message carries a file' })
  @IsOptional()
  @IsString()
  @Length(0, 2000)
  body?: string;

  @ApiPropertyOptional({
    example: ['chat/65f0c1a2b3c4d5e6f7081920/9f1c.webp'],
    description: 'Keys from POST /chat/attachments or /chat/attachments/audio, at most four',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  attachments?: string[];

  @ApiPropertyOptional({ example: '65f0c1a2b3c4d5e6f7081920', description: 'The message being answered, in this thread' })
  @IsOptional()
  @IsMongoId()
  replyTo?: string;
}

@ApiTags('Support')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get('messages')
  @ApiOperation({ summary: 'My thread with the platform, oldest first. Screen 30.' })
  mine(@CurrentUser() user: AuthUser) {
    return this.support.mine(user);
  }

  @Post('messages')
  @ApiOperation({ summary: 'Write to the platform' })
  send(@CurrentUser() user: AuthUser, @Body() dto: SupportBodyDto) {
    return this.support.send(user, dto.body ?? '', dto.attachments, dto.replyTo ?? null);
  }
}

@ApiTags('Admin · support')
@ApiBearerAuth()
@Controller('admin/support')
@Permissions('merchant_reviews')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'Support inbox: one row per merchant who wrote' })
  threads() {
    return this.support.threads();
  }

  @Get(':userId')
  @ApiOperation({ summary: 'One merchant thread' })
  thread(@Param('userId', new ParseObjectIdPipe('userId')) userId: string) {
    return this.support.thread(userId);
  }

  @Post(':userId/reply')
  @ApiOperation({ summary: 'Answer a merchant; they get a notification' })
  reply(
    @CurrentUser() user: AuthUser,
    @Param('userId', new ParseObjectIdPipe('userId')) userId: string,
    @Body() dto: SupportBodyDto,
  ) {
    return this.support.reply(user.id, userId, dto.body ?? '', dto.attachments, dto.replyTo ?? null);
  }

  @Delete(':userId/messages/:messageId')
  @ApiOperation({
    summary: 'Delete a support message you wrote',
    description:
      'Only your own words: the messages a merchant wrote stay. The merchant keeps a marker in the same ' +
      'place, here and in their chat list, so nothing disappears from their side without a trace.',
  })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('userId', new ParseObjectIdPipe('userId')) userId: string,
    @Param('messageId', new ParseObjectIdPipe('messageId')) messageId: string,
  ) {
    return this.support.remove(user.id, userId, messageId);
  }
}
