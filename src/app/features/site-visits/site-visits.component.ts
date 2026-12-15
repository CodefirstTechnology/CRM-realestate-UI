import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { PermissionService } from '../../core/services/permission.service';
import {
  type LeadItem,
  type PropertyItem,
  RealEstateApiService,
  type SiteVisitItem,
  type SiteVisitOutcomeResponse,
  type UserListItem,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';

@Component({
  selector: 'app-site-visits',
  standalone: true,
  imports: [FormsModule, RouterLink, CrmModalComponent],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Field Operations</p>
          <h1 class="re-title">Site Visits</h1>
          <p class="re-sub">Coordinate property tours, pickup requests, buyer interest, and post-visit follow-ups.</p>
        </div>
        <div class="re-actions">
          @if (perms.has('site_visits.create')) {
            <button type="button" class="leads__btn leads__btn--solid" (click)="openSchedule()">+ Schedule Visit</button>
          }
        </div>
      </header>

      @if (dealBridgeBanner(); as banner) {
        <div
          class="card p-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style="border-color: color-mix(in srgb, #22c55e 45%, var(--card-border)); background: color-mix(in srgb, #22c55e 8%, var(--surface))"
          role="status"
        >
          <div class="text-sm">
            <strong style="color: #15803d">{{ banner.title }}</strong>
            <span class="ml-1.5" style="color: var(--text-muted)">({{ banner.visitCode }})</span>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <a [routerLink]="['/deals', banner.dealId]" class="leads__btn leads__btn--solid" style="padding: 0.35rem 0.75rem">
              {{ banner.actionLabel }} &rarr;
            </a>
            <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.35rem 0.65rem" (click)="dealBridgeBanner.set(null)">
              Dismiss
            </button>
          </div>
        </div>
      }

      <section class="card leads__toolbar justify-between">
        <div class="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 min-w-0 w-full lg:w-auto">
          <div class="re-tabs">
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'today'" (click)="setTab('today')">Today</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'upcoming'" (click)="setTab('upcoming')">Upcoming</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'completed'" (click)="setTab('completed')">Completed</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'all'" (click)="setTab('all')">All Visits</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              type="date"
              class="re-control w-full sm:w-auto sm:min-w-[145px]"
              [ngModel]="selectedDate()"
              (ngModelChange)="onDateFilterChange($event)"
              aria-label="Filter site visits by date"
            />
            <button
              type="button"
              class="leads__btn leads__btn--ghost"
              style="padding: 0.32rem 0.65rem; font-size: 0.78rem"
              (click)="onDateFilterChange(todayIso)"
            >
              Today
            </button>
            @if (selectedDate()) {
              <button
                type="button"
                class="leads__btn leads__btn--ghost"
                style="padding: 0.32rem 0.65rem; font-size: 0.78rem"
                (click)="clearDateFilter()"
              >
                Clear Date &times;
              </button>
            }
          </div>
        </div>
        <label class="leads__search w-full sm:max-w-[300px]">
          <input class="leads__input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search code, buyer, property..." />
        </label>
      </section>

      <section class="card leads__table-wrap">
        <div class="leads__scroll">
          <table class="leads__table">
            <thead>
              <tr>
                <th>Time / Date</th>
                <th>Buyer (Name + Phone)</th>
                <th>Property</th>
                <th>Advisor</th>
                <th>Status</th>
                <th style="width: 1%; white-space: nowrap">Action</th>
              </tr>
            </thead>
            <tbody>
              @for (v of visits(); track v.id) {
                <tr>
                  <td>
                    <div class="font-medium">{{ formatDate(v.scheduledAt) }}</div>
                    <div class="flex flex-wrap items-center gap-1 mt-1">
                      <span class="leads__tag leads__tag--muted">{{ v.visitCode }}</span>
                      @if (v.pickupRequired) { <span class="leads__tag leads__tag--warn">Pickup</span> }
                    </div>
                  </td>
                  <td>
                    <a [routerLink]="['/leads', v.leadId]" class="leads__name-link">{{ v.leadName }}</a>
                    <div class="text-xs mt-0.5" style="color: var(--text-muted)">
                      @if (v.leadMobile) {
                        <a [href]="'tel:' + v.leadMobile" class="leads__name-link" style="font-weight: 500">{{ v.leadMobile }}</a>
                      } @else {
                        No phone
                      }
                    </div>
                  </td>
                  <td>
                    <a [routerLink]="['/properties', v.propertyId]" class="leads__name-link">{{ v.propertyTitle }}</a>
                    <div class="text-xs" style="color: var(--text-muted)">{{ v.propertyCode }} · {{ v.locality }}</div>
                  </td>
                  <td>{{ v.agentName }}</td>
                  <td>
                    <div class="flex flex-wrap items-center gap-1">
                      <span class="leads__tag" [class]="statusClass(v.visitStatus)">{{ v.visitStatus }}</span>
                      @if (v.buyerInterest) { <span class="leads__tag leads__tag--accent">{{ v.buyerInterest }}</span> }
                      @if (v.outcome) {
                        <span
                          class="leads__tag"
                          [class]="v.outcome === 'Positive' ? 'leads__tag--ok' : v.outcome === 'Negative' ? 'leads__tag--bad' : 'leads__tag--muted'"
                        >
                          {{ v.outcome }}
                        </span>
                      }
                    </div>
                    @if (v.feedbackNotes) {
                      <div class="text-xs mt-1 truncate max-w-[220px]" style="color: var(--text-muted)" [title]="v.feedbackNotes">
                        {{ v.feedbackNotes }}
                      </div>
                    }
                  </td>
                  <td style="white-space: nowrap">
                    <div class="inline-flex items-center gap-1.5">
                      @if (perms.has('site_visits.edit') && v.visitStatus !== 'Completed') {
                        <button
                          type="button"
                          class="leads__btn leads__btn--solid"
                          style="padding: 0.28rem 0.6rem; font-size: 0.75rem; line-height: 1.2"
                          title="Complete visit &amp; log feedback"
                          (click)="openComplete(v)"
                        >
                          Complete
                        </button>
                      }
                      @if (perms.has('site_visits.edit')) {
                        <button
                          type="button"
                          class="leads__btn leads__btn--ghost"
                          style="padding: 0.28rem 0.6rem; font-size: 0.75rem; line-height: 1.2"
                          (click)="openEdit(v)"
                        >
                          Edit
                        </button>
                      }
                      @if (perms.has('site_visits.delete')) {
                        <button
                          type="button"
                          class="leads__btn leads__btn--danger"
                          style="padding: 0.28rem 0.6rem; font-size: 0.75rem; line-height: 1.2"
                          (click)="confirmDelete(v)"
                        >
                          Delete
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="text-center p-6" style="color: var(--text-muted)">No site visits in this view.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <app-crm-modal
        [open]="scheduleOpen()"
        [title]="editingVisit() ? 'Edit Site Visit · ' + editingVisit()!.visitCode : 'Schedule Site Visit'"
        size="md"
        (dismiss)="closeScheduleModal()"
      >
        <form class="re-form-grid" (ngSubmit)="saveSchedule()">
          <label class="re-field re-field--full">
            <span class="re-label">Buyer Lead *</span>
            <select class="re-control" [(ngModel)]="scheduleForm.leadId" name="leadId" required>
              @if (editingVisit() && !hasLeadOption(scheduleForm.leadId)) {
                <option [ngValue]="editingVisit()!.leadId">{{ editingVisit()!.leadName }} ({{ editingVisit()!.leadMobile || 'No phone' }})</option>
              }
              @for (l of leads(); track l.id) { <option [ngValue]="l.id">{{ l.leadCode }} · {{ l.fullName }} ({{ l.mobile }})</option> }
            </select>
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Property *</span>
            <select class="re-control" [(ngModel)]="scheduleForm.propertyId" name="propertyId" required>
              @if (editingVisit() && !hasPropertyOption(scheduleForm.propertyId)) {
                <option [ngValue]="editingVisit()!.propertyId">{{ editingVisit()!.propertyCode }} · {{ editingVisit()!.propertyTitle }} ({{ editingVisit()!.locality }})</option>
              }
              @for (p of properties(); track p.id) { <option [ngValue]="p.id">{{ p.propertyCode }} · {{ p.title }} ({{ p.locality }})</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Scheduled Date &amp; Time *</span>
            <input type="datetime-local" class="re-control" [(ngModel)]="scheduleForm.scheduledAt" name="scheduledAt" required />
          </label>
          <label class="re-field">
            <span class="re-label">Advisor</span>
            <select class="re-control" [(ngModel)]="scheduleForm.agentId" name="agentId">
              <option [ngValue]="null">Unassigned</option>
              @if (editingVisit() && scheduleForm.agentId && !hasUserOption(scheduleForm.agentId)) {
                <option [ngValue]="scheduleForm.agentId">{{ editingVisit()!.agentName }}</option>
              }
              @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
            </select>
          </label>
          @if (editingVisit()) {
            <label class="re-field">
              <span class="re-label">Visit Status</span>
              <select class="re-control" [(ngModel)]="scheduleForm.visitStatus" name="visitStatus">
                <option value="Scheduled">Scheduled</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Completed">Completed</option>
                <option value="NoShow">No Show</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </label>
            <label class="re-field">
              <span class="re-label">Buyer Interest</span>
              <select class="re-control" [(ngModel)]="scheduleForm.buyerInterest" name="buyerInterest">
                <option value="">Not Rated</option>
                <option value="Hot">Hot (Ready for Token)</option>
                <option value="Warm">Warm (Considering)</option>
                <option value="Cold">Cold (Not Matched)</option>
              </select>
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Visit Outcome (Positive auto-creates Discussion Deal)</span>
              <select class="re-control" [(ngModel)]="scheduleForm.outcome" name="outcome">
                <option value="">Not Recorded</option>
                <option value="Positive">Positive (Proceed to Discussion Deal)</option>
                <option value="Neutral">Neutral (Needs Follow-up)</option>
                <option value="Negative">Negative (Not Interested)</option>
              </select>
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Next Follow-up Date &amp; Time (Optional)</span>
              <input type="datetime-local" class="re-control" [(ngModel)]="scheduleForm.nextFollowupAt" name="nextFollowupAt" />
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Feedback Notes</span>
              <textarea class="re-control" rows="2" [(ngModel)]="scheduleForm.feedbackNotes" name="feedbackNotes" placeholder="Notes from client visit..."></textarea>
            </label>
          }
          <label class="re-field re-field--full flex-row items-center gap-2">
            <input type="checkbox" [(ngModel)]="scheduleForm.pickupRequired" name="pickupRequired" />
            <span class="re-label">Cab / Buyer pickup required</span>
          </label>
          <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="closeScheduleModal()" [disabled]="saving()">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid" [disabled]="saving()">
              {{ saving() ? 'Saving...' : (editingVisit() ? 'Save Changes' : 'Schedule Visit') }}
            </button>
          </div>
        </form>
      </app-crm-modal>

      <app-crm-modal [open]="completeOpen()" title="Complete Visit & Log Feedback" size="md" (dismiss)="completeOpen.set(false)">
        <form class="grid gap-3" (ngSubmit)="submitComplete()">
          <label class="re-field">
            <span class="re-label">Visit Outcome</span>
            <select class="re-control" [(ngModel)]="completeForm.visitStatus" name="visitStatus">
              <option value="Completed">Completed</option>
              <option value="NoShow">No Show</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Buyer Interest Level</span>
            <select class="re-control" [(ngModel)]="completeForm.buyerInterest" name="buyerInterest">
              <option value="Hot">Hot (Ready for Token)</option>
              <option value="Warm">Warm (Considering)</option>
              <option value="Cold">Cold (Not Matched)</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Visit Outcome</span>
            <select class="re-control" [(ngModel)]="completeForm.outcome" name="outcome">
              <option value="">Not Recorded</option>
              <option value="Positive">Positive (Auto-create Discussion Deal)</option>
              <option value="Neutral">Neutral (Needs Follow-up)</option>
              <option value="Negative">Negative (Not Interested)</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Feedback Notes</span>
            <textarea class="re-control" rows="3" [(ngModel)]="completeForm.feedbackNotes" name="feedbackNotes" placeholder="Buyer liked layout, asked for negotiation..."></textarea>
          </label>
          <label class="re-field">
            <span class="re-label">Next Follow-up Date &amp; Time (Optional)</span>
            <input type="datetime-local" class="re-control" [(ngModel)]="completeForm.nextFollowupAt" name="nextFollowupAt" />
          </label>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="completeOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Save Feedback</button>
          </div>
        </form>
      </app-crm-modal>

      <app-crm-modal [open]="!!deleteTarget()" title="Delete Site Visit" size="sm" (dismiss)="cancelDelete()">
        @if (deleteTarget(); as target) {
          <div class="grid gap-4">
            <p class="text-sm" style="color: var(--text-primary)">
              Are you sure you want to delete site visit <strong>{{ target.visitCode }}</strong>?
            </p>
            <div class="p-3 rounded-lg text-xs grid gap-1" style="background: var(--bg-muted, rgba(148, 163, 184, 0.12)); color: var(--text-muted)">
              <div><strong>Buyer:</strong> {{ target.leadName }}@if (target.leadMobile) { · {{ target.leadMobile }} }</div>
              <div><strong>Property:</strong> {{ target.propertyTitle }}</div>
              <div><strong>Scheduled:</strong> {{ formatDate(target.scheduledAt) }}</div>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="cancelDelete()" [disabled]="deleting()">Cancel</button>
              <button type="button" class="leads__btn leads__btn--danger" (click)="executeDelete()" [disabled]="deleting()">
                {{ deleting() ? 'Deleting...' : 'Delete Visit' }}
              </button>
            </div>
          </div>
        }
      </app-crm-modal>
    </div>
  `,
})
export class SiteVisitsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  protected readonly perms = inject(PermissionService);

  protected readonly todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  protected readonly tab = signal<'today' | 'upcoming' | 'completed' | 'all'>('all');
  protected readonly selectedDate = signal('');
  protected readonly visits = signal<SiteVisitItem[]>([]);
  protected readonly leads = signal<LeadItem[]>([]);
  protected readonly properties = signal<PropertyItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly scheduleOpen = signal(false);
  protected readonly editingVisit = signal<SiteVisitItem | null>(null);
  protected readonly completeOpen = signal(false);
  protected readonly deleteTarget = signal<SiteVisitItem | null>(null);
  protected readonly dealBridgeBanner = signal<{
    dealId: number;
    visitCode: string;
    title: string;
    actionLabel: string;
  } | null>(null);
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);

  protected search = '';
  protected scheduleForm = this.emptyScheduleForm();
  protected completeForm = {
    visitStatus: 'Completed',
    buyerInterest: 'Warm',
    outcome: '',
    feedbackNotes: '',
    nextFollowupAt: '',
  };
  private activeVisitId = 0;

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'site-visit') {
        this.createFlow.clearActiveKind();
        this.openSchedule();
      }
    });
  }

  ngOnInit(): void {
    this.load();
    this.api.getLeads().subscribe({ next: (l) => this.leads.set(l) });
    this.api.getProperties().subscribe({ next: (p) => this.properties.set(p) });
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u) });
  }

  protected setTab(t: 'today' | 'upcoming' | 'completed' | 'all'): void {
    this.selectedDate.set('');
    this.tab.set(t);
    this.load();
  }

  protected onDateFilterChange(dateIso: string): void {
    this.selectedDate.set((dateIso ?? '').trim());
    this.load();
  }

  protected clearDateFilter(): void {
    this.selectedDate.set('');
    this.load();
  }

  protected load(): void {
    this.api.getSiteVisits(this.tab(), this.search, this.selectedDate()).subscribe({
      next: (rows) => this.visits.set(rows),
    });
  }

  protected openSchedule(): void {
    this.editingVisit.set(null);
    this.scheduleForm = this.emptyScheduleForm();
    this.scheduleForm.leadId = this.leads()[0]?.id ?? 0;
    this.scheduleForm.propertyId = this.properties()[0]?.id ?? 0;
    this.scheduleForm.agentId = this.users()[0]?.id ?? null;
    this.scheduleOpen.set(true);
  }

  protected openEdit(v: SiteVisitItem): void {
    this.editingVisit.set(v);
    this.scheduleForm = {
      leadId: v.leadId,
      propertyId: v.propertyId,
      agentId: v.agentId ?? null,
      scheduledAt: this.toLocalDatetimeInput(v.scheduledAt),
      pickupRequired: Boolean(v.pickupRequired),
      visitStatus: v.visitStatus || 'Scheduled',
      buyerInterest: v.buyerInterest || '',
      outcome: v.outcome || '',
      feedbackNotes: v.feedbackNotes || '',
      nextFollowupAt: v.nextFollowupAt ? this.toLocalDatetimeInput(v.nextFollowupAt) : '',
    };
    this.scheduleOpen.set(true);
  }

  protected closeScheduleModal(): void {
    this.scheduleOpen.set(false);
    this.editingVisit.set(null);
  }

  protected saveSchedule(): void {
    if (!this.scheduleForm.leadId || !this.scheduleForm.propertyId || !this.scheduleForm.scheduledAt) {
      this.toast.error('Lead, property, and scheduled date & time are required');
      return;
    }

    const editing = this.editingVisit();
    const payload = {
      leadId: this.scheduleForm.leadId,
      propertyId: this.scheduleForm.propertyId,
      agentId: this.scheduleForm.agentId,
      scheduledAt: new Date(this.scheduleForm.scheduledAt).toISOString(),
      pickupRequired: this.scheduleForm.pickupRequired,
      visitStatus: editing ? this.scheduleForm.visitStatus : 'Scheduled',
      buyerInterest: editing ? this.scheduleForm.buyerInterest : '',
      outcome: editing ? this.scheduleForm.outcome : '',
      feedbackNotes: editing ? this.scheduleForm.feedbackNotes : '',
      nextFollowupAt: editing && this.scheduleForm.nextFollowupAt
        ? new Date(this.scheduleForm.nextFollowupAt).toISOString()
        : null,
    };

    this.saving.set(true);
    const req$ = editing
      ? this.api.updateSiteVisit(editing.id, payload)
      : this.api.scheduleSiteVisit(payload);

    req$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.toast.success(editing ? 'Site visit updated' : 'Site visit scheduled');
        this.closeScheduleModal();
        this.handleDealBridgeResponse(res as SiteVisitOutcomeResponse);
        this.load();
      },
      error: () => {
        this.saving.set(false);
        this.toast.error(editing ? 'Failed to update site visit' : 'Failed to schedule visit');
      },
    });
  }

  protected openComplete(v: SiteVisitItem): void {
    this.activeVisitId = v.id;
    this.completeForm = {
      visitStatus: 'Completed',
      buyerInterest: v.buyerInterest || 'Warm',
      outcome: v.outcome || '',
      feedbackNotes: v.feedbackNotes || '',
      nextFollowupAt: v.nextFollowupAt ? this.toLocalDatetimeInput(v.nextFollowupAt) : '',
    };
    this.completeOpen.set(true);
  }

  protected submitComplete(): void {
    this.api.completeSiteVisit(this.activeVisitId, {
      visitStatus: this.completeForm.visitStatus,
      buyerInterest: this.completeForm.buyerInterest,
      outcome: this.completeForm.outcome,
      feedbackNotes: this.completeForm.feedbackNotes,
      nextFollowupAt: this.completeForm.nextFollowupAt ? new Date(this.completeForm.nextFollowupAt).toISOString() : null,
    }).subscribe({
      next: (res) => {
        this.toast.success('Site visit feedback logged');
        this.completeOpen.set(false);
        this.handleDealBridgeResponse(res);
        this.load();
      },
      error: () => this.toast.error('Failed to log site visit feedback'),
    });
  }

  private handleDealBridgeResponse(res: SiteVisitOutcomeResponse | null | undefined): void {
    if (!res?.dealId) return;
    if (res.dealCreated) {
      this.toast.success('Deal created in Discussion stage');
      this.dealBridgeBanner.set({
        dealId: res.dealId,
        visitCode: res.visitCode,
        title: 'Deal created in Discussion stage',
        actionLabel: 'Open Deal',
      });
    } else {
      this.toast.info('Linked to existing active Deal');
      this.dealBridgeBanner.set({
        dealId: res.dealId,
        visitCode: res.visitCode,
        title: 'Linked to existing active Deal',
        actionLabel: 'View Deal',
      });
    }
  }

  protected confirmDelete(v: SiteVisitItem): void {
    this.deleteTarget.set(v);
  }

  protected cancelDelete(): void {
    if (this.deleting()) return;
    this.deleteTarget.set(null);
  }

  protected executeDelete(): void {
    const target = this.deleteTarget();
    if (!target || this.deleting()) return;

    this.deleting.set(true);
    this.api.deleteSiteVisit(target.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.toast.success('Site visit deleted');
        this.load();
      },
      error: () => {
        this.deleting.set(false);
        this.toast.error('Failed to delete site visit');
      },
    });
  }

  protected hasLeadOption(leadId: number): boolean {
    return this.leads().some((l) => l.id === leadId);
  }

  protected hasPropertyOption(propertyId: number): boolean {
    return this.properties().some((p) => p.id === propertyId);
  }

  protected hasUserOption(userId: number): boolean {
    return this.users().some((u) => u.id === userId);
  }

  protected formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  protected statusClass(status: string): string {
    if (status === 'Completed') return 'leads__tag--ok';
    if (status === 'Scheduled' || status === 'Rescheduled') return 'leads__tag--accent';
    if (status === 'NoShow' || status === 'Cancelled') return 'leads__tag--bad';
    return 'leads__tag--muted';
  }

  private toLocalDatetimeInput(isoOrDate: string | Date): string {
    const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  private emptyScheduleForm() {
    return {
      leadId: 0,
      propertyId: 0,
      agentId: null as number | null,
      scheduledAt: this.toLocalDatetimeInput(new Date(Date.now() + 3600_000 * 4)),
      pickupRequired: false,
      visitStatus: 'Scheduled',
      buyerInterest: '',
      outcome: '',
      feedbackNotes: '',
      nextFollowupAt: '',
    };
  }
}
