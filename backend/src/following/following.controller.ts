import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { FollowingService } from './following.service';
import { FollowBrandDto, FollowModelDto } from './dto/following.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Following')
@ApiBearerAuth()
@Controller('following')
export class FollowingController {
  constructor(private readonly following: FollowingService) {}

  @Get()
  @ApiOperation({
    summary: 'The models and brands I follow, with today move',
    description:
      'Each model comes with the current market low, today delta and its own alert ' +
      'threshold, notify flag and paused state. Screen 25.',
  })
  list(@CurrentUser() user: AuthUser) {
    return this.following.list(user);
  }

  @Put('models/:phoneModelId')
  @ApiOperation({ summary: 'Follow a model, or change its alert threshold and toggle; safe to call twice' })
  followModel(
    @CurrentUser() user: AuthUser,
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Body() dto: FollowModelDto,
  ) {
    return this.following.followModel(user, phoneModelId, dto);
  }

  @Delete('models/:phoneModelId')
  @ApiOperation({ summary: 'Stop following a model' })
  unfollowModel(
    @CurrentUser() user: AuthUser,
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
  ) {
    return this.following.unfollowModel(user, phoneModelId);
  }

  @Put('brands/:brand')
  @ApiOperation({ summary: 'Follow a whole brand, including models added later' })
  followBrand(@CurrentUser() user: AuthUser, @Param('brand') brand: string, @Body() dto: FollowBrandDto) {
    return this.following.followBrand(user, brand, dto);
  }

  @Delete('brands/:brand')
  @ApiOperation({ summary: 'Stop following a brand' })
  unfollowBrand(@CurrentUser() user: AuthUser, @Param('brand') brand: string) {
    return this.following.unfollowBrand(user, brand);
  }
}
