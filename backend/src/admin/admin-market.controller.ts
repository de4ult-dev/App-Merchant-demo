import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { GroupHistoryQueryDto } from '../groups/dto/group.dto';
import { AdminPostsQueryDto } from './dto/admin-market.dto';

/** Read-only market views for admins. Actions on a merchant live on the merchant endpoints. */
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

  @Get('market/posts')
  @ApiOperation({ summary: 'Every offer with its seller; status=all for closed ones too, merchant=<id> for one merchant' })
  posts(@CurrentUser() user: AuthUser, @Query() query: AdminPostsQueryDto) {
    return this.admin.marketPosts(user, query);
  }
}
