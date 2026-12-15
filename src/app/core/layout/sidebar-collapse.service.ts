import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SidebarCollapseService {
  readonly collapsed = signal(false);
  readonly mobileOpen = signal(false);

  toggle(): void {
    this.collapsed.update((v) => !v);
  }

  setCollapsed(value: boolean): void {
    this.collapsed.set(value);
  }

  toggleMobile(): void {
    this.mobileOpen.update((v) => !v);
  }

  openMobile(): void {
    this.mobileOpen.set(true);
  }

  closeMobile(): void {
    this.mobileOpen.set(false);
  }
}
