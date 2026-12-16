import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { forbidden, unauthorized } from '../api-error';
import { AuthUser } from '../decorators/current-user.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ADMIN_ROLES, AdminPermission } from '../constants';

/**
 * Admin routes are guarded by permission, not by the role name alone: an admin
 * with only "prices" cannot review merchants. A super admin holds everything.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AdminPermission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const user = context.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) throw unauthorized('MISSING_TOKEN', 'Authentication required');

    if (!ADMIN_ROLES.includes(user.role)) {
      throw forbidden('FORBIDDEN_ROLE', 'This endpoint is only available to admins');
    }
    if (user.role === 'super_admin') return true;

    const held = user.permissions ?? [];
    const missing = required.filter((permission) => !held.includes(permission));
    if (missing.length) {
      throw forbidden(
        'FORBIDDEN_PERMISSION',
        `This endpoint needs the admin permission: ${missing.join(', ')}`,
      );
    }
    return true;
  }
}
