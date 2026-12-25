import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { MarketService } from './market.service';
import { ClosePostDto, CreatePostDto, PostsQueryDto, UpdatePostDto } from './dto/market.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { MerchantApprovedGuard } from '../common/guards/merchant-approved.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Market')
@ApiBearerAuth()
@Controller('market/posts')
export class MarketController {
  constructor(private readonly market: MarketService) {}

  @Post()
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'Publish a post in the open market (approved merchants only)',
    description: 'type is sale or wanted. It shows in the feed with your shop name and area. Screen 05.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.market.create(user, dto);
  }

  @Get()
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'The open market: every open post, newest first',
    description: 'Filter by type, brand or a text search. Open posts only unless status=closed or status=all, which the room uses so a sold offer keeps its place. before=<post id> returns the page older than that post, which is how the room keeps loading the board as it scrolls up. Screen 20.',
  })
  feed(@CurrentUser() user: AuthUser, @Query() query: PostsQueryDto) {
    return this.market.feed(user, query);
  }

  @Get('mine')
  @ApiOperation({
    summary: 'My posts, closed ones included, with views and chat counts',
    description: 'counts gives the open and closed totals for the tabs on screen 24.',
  })
  mine(@CurrentUser() user: AuthUser, @Query() query: PostsQueryDto) {
    return this.market.mine(user, query);
  }

  @Get(':id')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({ summary: 'One post; opening someone else counts a view' })
  one(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.market.one(user, id);
  }

  @Post(':id/chat')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'Open the thread with the seller of this post',
    description:
      'One thread per person per post: calling it again returns the same chat. Screens 20 and 22.',
  })
  chat(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.market.openChat(user, id);
  }

  @Patch(':id')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({ summary: 'Edit my open post: price, quantity, colour, area, notes' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.market.update(user, id, dto);
  }

  @Post(':id/close')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'Close my post with an outcome',
    description: 'result is sold or not_sold, plus the units and who took them. Screen 23.',
  })
  close(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ClosePostDto,
  ) {
    return this.market.close(user, id, dto);
  }
}
