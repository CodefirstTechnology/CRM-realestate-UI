import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class RouteLoadingService {
  private readonly router = inject(Router);
  private readonly _loading = signal(false);
  readonly loading = computed(() => this._loading());

  constructor() {
    this.router.events.subscribe((ev) => {
      if (ev instanceof NavigationStart) this._loading.set(true);
      else if (ev instanceof NavigationEnd || ev instanceof NavigationCancel || ev instanceof NavigationError) {
        this._loading.set(false);
      }
    });
  }
}
