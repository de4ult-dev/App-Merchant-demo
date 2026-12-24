import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service';
import { ListMerchantsQueryDto, ReasonDto } from './dto/admin.dto';
import { Permissions } from '../common/decorators/permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { NotificationsService } from '../notifications/notifications.service';

@ApiTags('Admin · merchant review')
@ApiBearerAuth()
@Controller('admin/merchants')
@Permissions('merchant_reviews')
export class AdminMerchantsController {
  constructor(
    private readonly admin: AdminService,
    private readonly notifications: NotificationsService,
  ) {}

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
  async approve(@Param('id', new ParseObjectIdPipe('id')) id: string, @CurrentUser() user: AuthUser) {
    const result = await this.admin.approve(id, user.id);
    await this.notifications.accountStatus(id, (result as any).alreadyApproved ? 'reinstated' : 'approved');
    return result;
  }

  @Post(':id/reject')
  @ApiOperation({
    summary: 'Reject a merchant',
    description: 'The reason is required and is shown back to the merchant. Rejecting an approved merchant revokes trading immediately.',
  })
  async reject(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.admin.reject(id, user.id, dto.reason);
    await this.notifications.accountStatus(id, 'rejected', dto.reason);
    return result;
  }

  @Post(':id/suspend')
  @ApiOperation({ summary: 'Suspend an approved merchant, with a reason shown to the merchant' })
  async suspend(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.admin.suspend(id, user.id, dto.reason);
    await this.notifications.accountStatus(id, 'suspended', dto.reason);
    return result;
  }

  @Post(':id/reinstate')
  @ApiOperation({ summary: 'Put a suspended merchant back to approved' })
  async reinstate(@Param('id', new ParseObjectIdPipe('id')) id: string, @CurrentUser() user: AuthUser) {
    const result = await this.admin.reinstate(id, user.id);
    await this.notifications.accountStatus(id, 'reinstated');
    return result;
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/stats')
@Roles('admin', 'super_admin')
export class AdminStatsController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  @ApiOperation({
    summary: 'Dashboard home numbers',
    description:
      'The market numbers are open to any admin. The merchant counts are only for an admin who may review ' +
      'merchants; anyone else gets merchants: null rather than numbers they cannot act on.',
  })
  stats(@CurrentUser() user: AuthUser) {
    return this.admin.stats(user);
  }
}
