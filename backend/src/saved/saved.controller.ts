import { Controller, Delete, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { SavedService } from './saved.service';
import { SavedQueryDto } from './dto/saved.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Saved')
@ApiBearerAuth()
@Controller('saved')
export class SavedController {
  constructor(private readonly saved: SavedService) {}

  @Get()
  @ApiOperation({
    summary: 'My saved list: offers and articles together',
    description:
      'Newest first. Each row says whether the offer is still open or the announcement ' +
      'is still published, so a closed item shows as unavailable instead of vanishing. ' +
      'counts gives the tab badges the design puts on المحفوظات.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: SavedQueryDto) {
    return this.saved.list(user, query);
  }

  @Get('ids')
  @ApiOperation({
    summary: 'Only the saved ids, for marking bookmarks across screens',
  })
  ids(@CurrentUser() user: AuthUser) {
    return this.saved.ids(user);
  }

  @Put(':kind/:targetId')
  @ApiOperation({ summary: 'Save an offer or an announcement; safe to call twice' })
  save(
    @CurrentUser() user: AuthUser,
    @Param('kind') kind: string,
    @Param('targetId', new ParseObjectIdPipe('targetId')) targetId: string,
  ) {
    return this.saved.save(user, kind, targetId);
  }

  @Delete(':kind/:targetId')
  @ApiOperation({ summary: 'Remove it from my saved list; safe to call twice' })
  unsave(
    @CurrentUser() user: AuthUser,
    @Param('kind') kind: string,
    @Param('targetId', new ParseObjectIdPipe('targetId')) targetId: string,
  ) {
    return this.saved.unsave(user, kind, targetId);
  }
}
