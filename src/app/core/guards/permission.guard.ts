import { inject } from '@angular/core';
import { CanMatchFn, Route, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { defaultHomeUrl } from '../auth/auth-role.util';
import { hasAnyPermission } from '../auth/permission.util';

export const permissionGuard: CanMatchFn = (route: Route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.parseUrl('/login');
  const required = (route.data?.['permissions'] as readonly string[] | undefined) ?? [];
  if (!required.length) return true;
  if (hasAnyPermission(user, required)) return true;
  return router.parseUrl(defaultHomeUrl(user));
};
