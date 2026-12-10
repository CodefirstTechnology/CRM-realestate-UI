import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable, NgZone } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class UserSessionTrackerService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);

  private lastHeartbeatSent = 0;
  private heartbeatTimerId: ReturnType<typeof setInterval> | null = null;
  private routerSub: Subscription | null = null;
  private isTrackingActive = false;
  private currentUserId: string | null = null;
  private currentToken: string | null = null;

  startTracking(userId: string | number, token: string | null): void {
    const uid = String(userId ?? '').trim();
    if (!uid || uid === '0') return;
    this.currentUserId = uid;
    this.currentToken = token;

    if (this.isTrackingActive) {
      this.sendHeartbeat(true);
      return;
    }

    this.isTrackingActive = true;
    this.sendHeartbeat(true);

    this.routerSub = this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe(() => this.sendHeartbeat());

    this.zone.runOutsideAngular(() => {
      this.heartbeatTimerId = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          this.zone.run(() => this.sendHeartbeat());
        }
      }, 120_000);
    });
  }

  stopTracking(): void {
    this.isTrackingActive = false;
    this.currentUserId = null;
    this.currentToken = null;
    this.routerSub?.unsubscribe();
    this.routerSub = null;
    if (this.heartbeatTimerId != null) {
      clearInterval(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
  }

  sendHeartbeat(force = false): void {
    const uid = this.currentUserId;
    if (!uid || !/^\d+$/.test(uid)) return;
    const now = Date.now();
    if (!force && now - this.lastHeartbeatSent < 30_000) return;
    this.lastHeartbeatSent = now;

    const base = environment.apiUrl.replace(/\/$/, '');
    const params = new HttpParams().set('userId', uid);
    const headers = this.currentToken ? new HttpHeaders({ Authorization: `Bearer ${this.currentToken}` }) : undefined;

    this.http.post(`${base}/auth/heartbeat`, {}, { params, headers }).subscribe({ error: () => {} });
  }
}
