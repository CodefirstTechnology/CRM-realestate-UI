import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CreateFlowService, type QuickCreateKind } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { NotificationsPanelComponent } from '../../features/notifications/notifications-panel.component';
import { ProfilePanelComponent } from '../../features/profile/profile-panel.component';
import { ThemeSettingsComponent } from '../../features/theme-settings/theme-settings.component';

@Component({
  selector: 'app-crm-shell-overlays',
  standalone: true,
  imports: [CrmModalComponent, ThemeSettingsComponent, ProfilePanelComponent, NotificationsPanelComponent],
  template: `
    <app-theme-settings />
    <app-profile-panel />
    <app-notifications-panel />
    <app-crm-modal [open]="createFlow.pickerOpen()" title="Quick Create" size="sm" (dismiss)="createFlow.closePicker()">
      <div class="qc-grid">
        <button type="button" class="qc-btn" (click)="go('property', '/properties')">
          <strong>+ Property Listing</strong>
          <span>Plot, Flat, Villa, or Commercial</span>
        </button>
        <button type="button" class="qc-btn" (click)="go('lead', '/leads')">
          <strong>+ Buyer Lead</strong>
          <span>Capture buyer budget &amp; preference</span>
        </button>
        <button type="button" class="qc-btn" (click)="go('site-visit', '/site-visits')">
          <strong>+ Schedule Site Visit</strong>
          <span>Assign advisor &amp; property tour</span>
        </button>
        <button type="button" class="qc-btn" (click)="go('deal', '/deals')">
          <strong>+ New Booking / Deal</strong>
          <span>Record token &amp; payment milestones</span>
        </button>
        <button type="button" class="qc-btn" (click)="go('contact', '/contacts')">
          <strong>+ Contact</strong>
          <span>Buyer, Owner, Investor, or Partner</span>
        </button>
        <button type="button" class="qc-btn" (click)="go('follow-up', '/follow-ups')">
          <strong>+ Follow-up Reminder</strong>
          <span>Callback or SLA reminder</span>
        </button>
      </div>
    </app-crm-modal>
  `,
  styles: [`
    .qc-grid { display: grid; gap: 0.6rem; }
    .qc-btn {
      display: flex; flex-direction: column; align-items: flex-start; gap: 0.15rem;
      padding: 0.75rem 0.9rem; border-radius: 10px;
      border: 1px solid var(--card-border); background: var(--surface);
      color: var(--text-primary); cursor: pointer; text-align: left;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .qc-btn:hover {
      border-color: var(--tertiary-color);
      background: color-mix(in srgb, var(--tertiary-color) 8%, var(--surface));
    }
    .qc-btn strong { font-size: 0.875rem; font-weight: 700; color: var(--tertiary-color); }
    .qc-btn span { font-size: 0.75rem; color: var(--text-muted); }
  `],
})
export class CrmShellOverlaysComponent {
  protected readonly createFlow = inject(CreateFlowService);
  private readonly router = inject(Router);

  protected go(kind: QuickCreateKind, route: string): void {
    this.createFlow.triggerCreate(kind);
    void this.router.navigateByUrl(route);
  }
}
