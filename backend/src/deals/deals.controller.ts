import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { DealsService } from './deals.service';
import { PickOfferDto } from '../requests/dto/request.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Requests')
@ApiBearerAuth()
@Controller('requests')
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Post(':id/pick')
  @Roles('user')
  @ApiOperation({
    summary: 'Pick one offer (owner only)',
    description:
      'Closes the request, marks the winner won and the others lost, and opens the private chat.',
  })
  pick(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: PickOfferDto,
  ) {
    return this.deals.pick(user, id, dto.offerId);
  }
}
