import type { UserSession } from './auth.models';

export const ROLE_ID_USER = 1;
export const ROLE_ID_ADMIN = 2;

export function homeUrlForRoleId(_roleId: number): string {
  return '/dashboard';
}

export function isAdmin(user: UserSession | null | undefined): boolean {
  if (!user) return false;
  if ((user.permissions ?? []).some((p) => p.code === 'settings.manage' || p.code === 'roles.manage')) {
    return true;
  }
  const label = (user.role ?? '').trim().toLowerCase();
  if (label === 'admin' || label === 'administrator' || label.includes('admin')) return true;
  return user.roleId === ROLE_ID_ADMIN;
}

export function defaultHomeUrl(_user: UserSession | null | undefined): string {
  return '/dashboard';
}
