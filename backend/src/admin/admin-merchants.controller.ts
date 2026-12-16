import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service';
import { ListMerchantsQueryDto, ReasonDto } from './dto/admin.dto';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Admin · merchant review')
@ApiBearerAuth()
@Controller('admin/merchants')
@Permissions('merchant_reviews')
export class AdminMerchantsController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  @ApiOperation({
    summary: 'Merchant queue by status',
    description: 'status is under_review (default), approved, rejected, suspended or all.',
  })
  list(@Query() query: ListMerchantsQueryDto) {
    return this.admin.listMerchants(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One merchant, with the registry photo link' })
  get(@Param('id', new ParseObjectIdPipe('id')) id: string) {
    return this.admin.getMerchant(id);
  }

  @Post(':id/approve')
  @ApiOperation({
    summary: 'Approve a merchant',
    description:
      'Safe to call twice: the second call answers alreadyApproved: true. Nothing but the ' +
      'contact name and mobile is required in the demo. A suspended merchant is reinstated instead.',
  })
  approve(@Param('id', new ParseObjectIdPipe('id')) id: string, @CurrentUser() user: AuthUser) {
    return this.admin.approve(id, user.id);
  }

  @Post(':id/reject')
  @ApiOperation({
    summary: 'Reject a merchant',
    description: 'The reason is required and is shown back to the merchant. Rejecting an approved merchant revokes trading immediately.',
  })
  reject(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.admin.reject(id, user.id, dto.reason);
  }

  @Post(':id/suspend')
  @ApiOperation({ summary: 'Suspend an approved merchant, with a reason shown to the merchant' })
  suspend(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.admin.suspend(id, user.id, dto.reason);
  }

  @Post(':id/reinstate')
  @ApiOperation({ summary: 'Put a suspended merchant back to approved' })
  reinstate(@Param('id', new ParseObjectIdPipe('id')) id: string, @CurrentUser() user: AuthUser) {
    return this.admin.reinstate(id, user.id);
  }
}
