import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { GroupsService } from './groups.service';
import { GroupHistoryQueryDto, SendGroupMessageDto } from './dto/group.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Merchant group')
@ApiBearerAuth()
@Controller('groups/merchant')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  @ApiOperation({
    summary: 'The global merchant group: members, message count and whether you can post',
  })
  overview(@CurrentUser() user: AuthUser) {
    return this.groups.overview(user);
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
    return this.groups.send(user, dto.body ?? '', dto.attachments);
  }

  @Get('messages/:id')
  @ApiOperation({ summary: 'One group message' })
  one(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.groups.assertCanRead(user).then(async () => ({
      message: await this.groups.findForCursor(id),
    }));
  }
}
