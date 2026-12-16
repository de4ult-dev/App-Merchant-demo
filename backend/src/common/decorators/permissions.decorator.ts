import { SetMetadata } from '@nestjs/common';
import { AdminPermission } from '../constants';

export const PERMISSIONS_KEY = 'adminPermissions';

/**
 * Restricts an admin route to admins holding every listed permission.
 * A super admin passes every check; an admin needs the permission granted to him.
 * Enforced by PermissionsGuard, so no handler writes its own role check.
 */
export const Permissions = (...permissions: AdminPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
