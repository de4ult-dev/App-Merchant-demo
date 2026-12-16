import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '../constants';

export interface AuthUser {
  id: string;
  role: UserRole;
  permissions: string[];
  name: string | null;
  mobile: string;
  email: string | null;
}

/** The authenticated user, loaded fresh from the database by JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthUser;
  },
);
