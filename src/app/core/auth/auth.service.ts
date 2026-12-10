import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, Observable, of, timeout } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ProfilePanelService } from '../profile/profile-panel.service';
import { ToastService } from '../toast/toast.service';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from './auth.constants';
import { homeUrlForRoleId } from './auth-role.util';
import { parsePermissionsFromApi } from './permission.util';
import type { ChangePasswordPayload, ChangePasswordResult, RegisterPayload, UserSession } from './auth.models';

export interface LoginResult {
  ok: boolean;
  error?: string;
  redirectTo?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly profilePanel = inject(ProfilePanelService);

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<UserSession | null>(null);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();

  constructor() {
    this.hydrateFromStorage();
  }

  isAuthenticated(): boolean {
    return !!this._token();
  }

  hydrateFromStorage(): void {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const raw = localStorage.getItem(AUTH_USER_KEY);
    if (!token || !raw) {
      this._token.set(null);
      this._user.set(null);
      return;
    }
    try {
      const user = JSON.parse(raw) as UserSession;
      if (!user?.email) throw new Error('invalid');
      this._token.set(token);
      this._user.set(user);
      this.refreshSessionPermissions();
    } catch {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      this._token.set(null);
      this._user.set(null);
    }
  }

  setSession(token: string, user: UserSession): void {
    this._token.set(token);
    this._user.set(user);
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  }

  loginWithCredentials(email: string, password: string): Observable<LoginResult> {
    const base = environment.apiUrl.replace(/\/$/, '');
    return this.http.post<Record<string, unknown>>(`${base}/auth/login`, { email: email.trim(), password }).pipe(
      timeout(15000),
      map((res) => {
        const token = String(res['token'] ?? '');
        if (!token) return { ok: false, error: 'No session token returned.' };
        const roleId = Number(res['roleId'] ?? 1);
        const session: UserSession = {
          id: String(res['id'] ?? ''),
          email: String(res['email'] ?? email.trim()),
          name: String(res['fullName'] ?? email.trim()),
          role: String(res['role'] ?? 'Property Advisor'),
          roleId,
          permissions: parsePermissionsFromApi(res['permissions']),
          lastActiveAt: (res['lastActiveAt'] as string | null) ?? null,
          firstLoginAt: (res['firstLoginAt'] as string | null) ?? null,
          isOnline: Boolean(res['isOnline'] ?? true),
        };
        this.setSession(token, session);
        return { ok: true, redirectTo: homeUrlForRoleId(roleId) };
      }),
      catchError((err: unknown) => {
        const msg = err instanceof HttpErrorResponse && typeof err.error === 'string' && err.error.trim()
          ? err.error.trim()
          : 'Invalid email or password.';
        return of({ ok: false, error: msg });
      }),
    );
  }

  register(payload: RegisterPayload): Observable<LoginResult> {
    const base = environment.apiUrl.replace(/\/$/, '');
    return this.http.post<unknown>(`${base}/auth/register`, payload).pipe(
      timeout(15000),
      map(() => ({ ok: true as const })),
      catchError((err: unknown) => {
        const msg = err instanceof HttpErrorResponse && typeof err.error === 'string' ? err.error : 'Could not create user.';
        return of({ ok: false as const, error: msg });
      }),
    );
  }

  changePassword(payload: ChangePasswordPayload): Observable<ChangePasswordResult> {
    const base = environment.apiUrl.replace(/\/$/, '');
    return this.http.post<unknown>(`${base}/auth/change-password`, payload).pipe(
      timeout(15000),
      map(() => ({ ok: true as const })),
      catchError((err: unknown) => {
        const msg = err instanceof HttpErrorResponse && typeof err.error === 'string' ? err.error : 'Could not change password.';
        return of({ ok: false as const, error: msg });
      }),
    );
  }

  refreshSessionPermissions(): void {
    const token = this._token();
    const user = this._user();
    const base = environment.apiUrl.replace(/\/$/, '');
    if (!token || !user?.id || !/^\d+$/.test(user.id)) return;
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    this.http.get<unknown>(`${base}/rbac/me/permissions`, { headers }).subscribe({
      next: (body) => {
        const perms = parsePermissionsFromApi(body);
        const updated: UserSession = { ...user, permissions: perms };
        this._user.set(updated);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
      },
      error: () => {},
    });
  }

  async signOut(): Promise<void> {
    const token = this._token();
    const user = this._user();
    this.profilePanel.close();
    const base = environment.apiUrl.replace(/\/$/, '');
    if (token && user?.id) {
      try {
        const uid = Number(user.id);
        await firstValueFrom(
          this.http.post(`${base}/auth/logout`, { userId: uid, email: user.email }, {
            params: new HttpParams().set('userId', String(uid)),
          }).pipe(timeout(5000), catchError(() => of(null))),
        );
      } catch {}
    }
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    this._token.set(null);
    this._user.set(null);
    this.toast.success('You have been successfully logged out');
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
