import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CatalogService } from './catalog.service';
import {
  CompareQueryDto,
  CreatePhoneModelDto,
  ListPhoneModelsQueryDto,
  SearchPhoneModelsQueryDto,
  UpdatePhoneModelDto,
} from './dto/phone-model.dto';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Phone catalog')
@ApiBearerAuth()
@Controller('admin/phone-models')
@Permissions('prices')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Post()
  @ApiOperation({
    summary: 'Add a phone model and its specs (prices permission)',
    description: 'Admins enter the catalog by hand for now; the Excel import comes later.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePhoneModelDto) {
    return this.catalog.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List or search the catalog (prices permission)' })
  list(@Query() query: ListPhoneModelsQueryDto) {
    return this.catalog.listForAdmin(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a phone model or its specs (prices permission)' })
  update(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: UpdatePhoneModelDto,
  ) {
    return this.catalog.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a phone model (prices permission)' })
  remove(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.catalog.remove(id);
  }
}

@ApiTags('Phone catalog')
@ApiBearerAuth()
@Controller('phone-models')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({
    summary: 'Search phone models by brand, model or alias',
    description: 'Reads the catalog the admins fill in. Any signed-in account may search.',
  })
  search(@Query() query: SearchPhoneModelsQueryDto) {
    return this.catalog.search(query);
  }

  @Get('compare')
  @ApiOperation({
    summary: 'Compare two or three phone models',
    description: 'Returns the models side by side and the spec fields that differ.',
  })
  compare(@Query() query: CompareQueryDto) {
    return this.catalog.compare(query.ids);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One phone model with its specs' })
  get(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.catalog.getOne(id);
  }
}
