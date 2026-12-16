import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service';
import { CreateAdminDto, UpdateAdminPermissionsDto } from './dto/admin.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Admin · admins')
@ApiBearerAuth()
@Controller('admin/admins')
@Roles('super_admin')
export class AdminsController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  @ApiOperation({ summary: 'Every admin and what each may do (super admin only)' })
  list() {
    return this.admin.listAdmins();
  }

  @Post()
  @ApiOperation({
    summary: 'Make an account an admin with a granted set of permissions (super admin only)',
    description:
      'The account is created if that mobile has never signed in, or promoted if it has. ' +
      'The admin can then do only the work granted here.',
  })
  create(@Body() dto: CreateAdminDto) {
    return this.admin.createAdmin(dto);
  }

  @Patch(':id/permissions')
  @ApiOperation({ summary: 'Replace the permissions granted to an admin (super admin only)' })
  update(
    @Param('id', new ParseObjectIdPipe('id')) id: string,
    @Body() dto: UpdateAdminPermissionsDto,
  ) {
    return this.admin.updateAdminPermissions(id, dto.permissions);
  }
}
