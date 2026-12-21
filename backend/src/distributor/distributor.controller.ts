import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { DistributorService } from './distributor.service';
import {
  AdminSellingPriceQueryDto,
  SellingPriceVariantQueryDto,
  ChangesQueryDto,
  HistoryQueryDto,
  CreateDistributorDto,
  MarketQueryDto,
  SetSellingPriceDto,
  AdminPriceBoardQueryDto,
} from './dto/distributor.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Distributor')
@ApiBearerAuth()
@Controller('distributor')
@Roles('distributor')
export class DistributorController {
  constructor(private readonly distributor: DistributorService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'The signed-in distributor: company, how many models it prices, last update',
  })
  overview(@CurrentUser() user: AuthUser) {
    return this.distributor.overview(user);
  }

  @Get('selling-prices')
  @ApiOperation({ summary: 'My selling prices, newest change first' })
  list(@CurrentUser() user: AuthUser) {
    return this.distributor.listOwn(user);
  }

  @Put('selling-prices/:phoneModelId')
  @ApiOperation({
    summary: 'Set or replace my selling price for a model, or for one of its variants',
    description:
      'The selling price is what the distributor sells at, not a wholesale price. Send colour and ' +
      'storageGb to price one variant; send neither for the model-level price, which is how every ' +
      'row written before variants looks. Sending the same variant again replaces the number.',
  })
  set(
    @CurrentUser() user: AuthUser,
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Body() dto: SetSellingPriceDto,
  ) {
    return this.distributor.setSellingPrice(user, phoneModelId, dto);
  }

  @Delete('selling-prices/:phoneModelId')
  @ApiOperation({
    summary: 'Remove my selling price for a model, or for one of its variants',
    description: 'Pass colour and storageGb to remove one variant; omit both to remove the model-level price.',
  })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Query() query: SellingPriceVariantQueryDto,
  ) {
    return this.distributor.removeSellingPrice(user, phoneModelId, query);
  }
}

@ApiTags('Distributor')
@ApiBearerAuth()
@Controller('admin')
export class AdminDistributorController {
  constructor(private readonly distributor: DistributorService) {}

  @Post('distributors')
  @Roles('super_admin')
  @ApiOperation({
    summary: 'Make an account a distributor with its company name (super admin only)',
    description: 'The account is created if that mobile has never signed in, or promoted if it has.',
  })
  create(@Body() dto: CreateDistributorDto) {
    return this.distributor.createDistributor(dto);
  }

  @Get('distributor-selling-prices')
  @Permissions('prices')
  @ApiOperation({ summary: 'The selling prices the distributors entered (prices permission)' })
  list(@Query() query: AdminSellingPriceQueryDto) {
    return this.distributor.listAll(query);
  }
}

@ApiTags('Market prices')
@ApiBearerAuth()
@Controller('market-prices')
export class MarketPricesController {
  constructor(private readonly distributor: DistributorService) {}

  @Get()
  @ApiOperation({
    summary: 'The selling-price range per phone model across distributors',
    description:
      'What the app price page reads: the lowest and highest selling price distributors entered. ' +
      'A model nobody priced reports null.',
  })
  list(@Query() query: MarketQueryDto) {
    return this.distributor.market(query);
  }

  @Get('changes/today')
  @ApiOperation({
    summary: 'What moved today, biggest move first',
    description:
      'Per model: the market low at the start of the day, the market low now, the delta and ' +
      'the direction. Filter with direction=up or down. This is screen 18.',
  })
  changes(@Query() query: ChangesQueryDto) {
    return this.distributor.changesToday(query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'The three counters on the price page header',
    description: 'How many models changed today, how many went up, how many went down, and the last update.',
  })
  summary() {
    return this.distributor.summary();
  }

  @Get(':phoneModelId/history')
  @ApiOperation({ summary: 'Per-day price history for one model' })
  history(
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.distributor.history(phoneModelId, query.days ?? 30);
  }

  @Get(':phoneModelId')
  @ApiOperation({ summary: 'Every distributor selling price for one model, cheapest first' })
  one(@Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string) {
    return this.distributor.marketForModel(phoneModelId);
  }
}

/**
 * The platform's own price list: admins with the prices permission set the price of each model
 * (and of each colour/storage variant). The app's price tab reads it like any other source.
 */
@ApiTags('Admin pricing')
@ApiBearerAuth()
@Controller('admin/prices')
@Permissions('prices')
export class AdminPricesController {
  constructor(private readonly distributor: DistributorService) {}

  @Get()
  @ApiOperation({ summary: 'The pricing board: catalog models with the platform price per model and variant' })
  board(@Query() query: AdminPriceBoardQueryDto) {
    return this.distributor.adminPriceBoard(query);
  }

  @Get(':phoneModelId/history')
  @ApiOperation({ summary: 'Every change to the platform price of one model, with the admin who made it' })
  history(@Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string) {
    return this.distributor.adminPriceHistory(phoneModelId);
  }

  @Put(':phoneModelId')
  @ApiOperation({
    summary: 'Set the platform price of a model, or of one of its variants',
    description: 'Send colour and/or storageGb for a variant; omit both for the model price. Followers are notified when it moves.',
  })
  set(
    @CurrentUser() user: AuthUser,
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Body() dto: SetSellingPriceDto,
  ) {
    return this.distributor.adminSetPrice(user, phoneModelId, dto);
  }

  @Delete(':phoneModelId')
  @ApiOperation({ summary: 'Remove the platform price of a model or of one variant' })
  remove(
    @Param('phoneModelId', new ParseObjectIdPipe('phoneModelId')) phoneModelId: string,
    @Query() query: SellingPriceVariantQueryDto,
  ) {
    return this.distributor.adminRemovePrice(phoneModelId, query);
  }
}
