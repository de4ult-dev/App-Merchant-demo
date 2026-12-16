import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { RequestsService } from './requests.service';
import { CreateRequestDto, ListRequestsQueryDto } from './dto/request.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Requests')
@ApiBearerAuth()
@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post()
  @Roles('user')
  @ApiOperation({
    summary: 'Post a request for a phone (buyer only)',
    description: 'Every field is optional; an empty field means open. Posting {} is valid.',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRequestDto) {
    return this.requests.create(user, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List requests',
    description:
      'An approved merchant sees open requests; a buyer sees their own; an admin sees everything.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: ListRequestsQueryDto) {
    return this.requests.list(user, query);
  }

  @Get('mine')
  @Roles('user')
  @ApiOperation({ summary: 'My requests, with offer counts and the chat id once a deal closed' })
  mine(@CurrentUser() user: AuthUser) {
    return this.requests.listMine(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One request' })
  get(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.requests.get(user, id);
  }

  @Patch(':id/cancel')
  @Roles('user')
  @ApiOperation({ summary: 'Cancel my open request' })
  cancel(@CurrentUser() user: AuthUser, @Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.requests.cancel(user, id);
  }
}
