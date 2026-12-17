import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

import { SupportService } from './support.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

export class SupportBodyDto {
  @ApiProperty({ example: 'مش لاقي عرضي في السوق' })
  @IsString()
  @Length(1, 2000)
  body: string;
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
    return this.support.send(user, dto.body);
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
    return this.support.reply(user.id, userId, dto.body);
  }
}
