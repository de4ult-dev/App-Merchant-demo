import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

import { AdminService } from './admin.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { GroupHistoryQueryDto } from '../groups/dto/group.dto';
import { PostsQueryDto } from '../market/dto/market.dto';

export class AdminPostsQueryDto extends PostsQueryDto {
  @ApiPropertyOptional({ example: '65f0c1a2b3c4d5e6f7081920', description: "One merchant's offers (the merchant page id)" })
  @IsOptional()
  @IsMongoId({ message: 'merchant must be a merchant id' })
  merchant?: string;
}

/**
 * The market as the team watching it sees it: the room and the offers, read-only. The room has no
 * moderator delete by the team's decision; what an admin can do about a merchant (suspend) lives
 * on the merchant page, which every row here links to.
 */
@ApiTags('Admin · market')
@ApiBearerAuth()
@Controller('admin')
@Permissions('merchant_reviews')
export class AdminMarketController {
  constructor(private readonly admin: AdminService) {}

  @Get('room/messages')
  @ApiOperation({ summary: 'The merchant room, oldest first, each sender with their merchant page id, shop name and status' })
  room(@CurrentUser() user: AuthUser, @Query() query: GroupHistoryQueryDto) {
    return this.admin.roomMessages(user, { limit: query.limit ?? 30, before: query.before });
  }

  @Get('market/posts')
  @ApiOperation({ summary: 'Every offer with its seller; status=all for closed ones too, merchant=<id> for one merchant' })
  posts(@CurrentUser() user: AuthUser, @Query() query: AdminPostsQueryDto) {
    return this.admin.marketPosts(user, query);
  }
}
