import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { forbidden, unauthorized } from '../api-error';
import { AuthUser } from '../decorators/current-user.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../constants';

/** Turns @Roles('admin') into a guard instead of a hand-written check in each handler. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const user = context.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) throw unauthorized('MISSING_TOKEN', 'Authentication required');
    if (!roles.includes(user.role)) {
      throw forbidden(
        'FORBIDDEN_ROLE',
        `This endpoint is only available to: ${roles.join(', ')}`,
      );
    }
    return true;
  }
}
