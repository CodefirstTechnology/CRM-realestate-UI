import { Injectable, signal } from '@angular/core';

export type QuickCreateKind = 'property' | 'lead' | 'site-visit' | 'deal' | 'contact' | 'follow-up';

@Injectable({ providedIn: 'root' })
export class CreateFlowService {
  readonly pickerOpen = signal(false);
  readonly activeKind = signal<QuickCreateKind | null>(null);

  openPicker(): void {
    this.pickerOpen.set(true);
  }

  closePicker(): void {
    this.pickerOpen.set(false);
  }

  triggerCreate(kind: QuickCreateKind): void {
    this.pickerOpen.set(false);
    this.activeKind.set(kind);
  }

  clearActiveKind(): void {
    this.activeKind.set(null);
  }

  closeAll(): void {
    this.pickerOpen.set(false);
    this.activeKind.set(null);
  }
}
