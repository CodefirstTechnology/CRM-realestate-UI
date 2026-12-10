import type { UserPermission } from './permission.models';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: string;
  roleId: number;
  permissions?: UserPermission[];
  lastActiveAt?: string | null;
  firstLoginAt?: string | null;
  isOnline?: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  roleId?: number | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export type ChangePasswordResult = { ok: true } | { ok: false; error: string };
