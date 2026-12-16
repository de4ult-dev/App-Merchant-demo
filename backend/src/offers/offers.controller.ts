import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { OffersService } from './offers.service';
import { CreateOfferDto, UpdateOfferDto } from './dto/offer.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { MerchantApprovedGuard } from '../common/guards/merchant-approved.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Offers')
@ApiBearerAuth()
@Controller()
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Post('requests/:id/offers')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'Offer on a request (approved merchants only)',
    description:
      'One live offer per merchant per request. The merchant is published as a stable ' +
      'alias, "Merchant #1", "Merchant #2", and never by name in this response.',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: CreateOfferDto,
  ) {
    return this.offers.create(user, id, dto);
  }

  @Get('requests/:id/offers')
  @ApiOperation({
    summary: 'Offers on a request, cheapest first, anonymous',
    description:
      'The merchant object appears only for an admin, or for the request owner on the offer they picked.',
  })
  list(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.offers.listForViewer(user, id);
  }

  @Patch('offers/:offerId')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({ summary: 'Edit my offer while the request is open' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('offerId', new ParseObjectIdPipe('offerId')) offerId: string,
    @Body() dto: UpdateOfferDto,
  ) {
    return this.offers.update(user, offerId, dto);
  }

  @Delete('offers/:offerId')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({ summary: 'Withdraw my offer; it disappears from the list' })
  withdraw(
    @CurrentUser() user: AuthUser,
    @Param('offerId', new ParseObjectIdPipe('offerId')) offerId: string,
  ) {
    return this.offers.withdraw(user, offerId);
  }
}
