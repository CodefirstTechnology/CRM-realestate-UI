import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import {
  type LeadItem,
  type PropertyItem,
  RealEstateApiService,
  type SiteVisitItem,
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
          <button type="button" class="leads__btn leads__btn--solid" (click)="openSchedule()">+ Schedule Visit</button>
        </div>
      </header>

      <section class="card leads__toolbar justify-between">
        <div class="flex flex-wrap items-center gap-3">
          <div class="re-tabs">
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'today'" (click)="setTab('today')">Today</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'upcoming'" (click)="setTab('upcoming')">Upcoming</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'completed'" (click)="setTab('completed')">Completed</button>
            <button type="button" class="re-tab" [class.is-active]="!selectedDate() && tab() === 'all'" (click)="setTab('all')">All Visits</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              type="date"
              class="re-control"
              style="width: auto; min-width: 145px"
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
        <label class="leads__search" style="max-width: 300px">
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
                <th>Action</th>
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
                    </div>
                    @if (v.feedbackNotes) {
                      <div class="text-xs mt-1 truncate max-w-[220px]" style="color: var(--text-muted)" [title]="v.feedbackNotes">
                        {{ v.feedbackNotes }}
                      </div>
                    }
                  </td>
                  <td>
                    <div class="flex gap-2">
                      @if (v.visitStatus !== 'Completed') {
                        <button type="button" class="leads__btn leads__btn--solid" style="padding: 0.25rem 0.6rem" (click)="openComplete(v)">
                          Complete / Feedback
                        </button>
                      }
                      <button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="remove(v)">Delete</button>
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

      <app-crm-modal [open]="scheduleOpen()" title="Schedule Site Visit" size="md" (dismiss)="scheduleOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="saveSchedule()">
          <label class="re-field re-field--full">
            <span class="re-label">Buyer Lead *</span>
            <select class="re-control" [(ngModel)]="scheduleForm.leadId" name="leadId" required>
              @for (l of leads(); track l.id) { <option [ngValue]="l.id">{{ l.leadCode }} · {{ l.fullName }} ({{ l.mobile }})</option> }
            </select>
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Property *</span>
            <select class="re-control" [(ngModel)]="scheduleForm.propertyId" name="propertyId" required>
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
              @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
            </select>
          </label>
          <label class="re-field re-field--full flex-row items-center gap-2">
            <input type="checkbox" [(ngModel)]="scheduleForm.pickupRequired" name="pickupRequired" />
            <span class="re-label">Cab / Buyer pickup required</span>
          </label>
          <div class="re-field re-field--full flex justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="scheduleOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Schedule Visit</button>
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
    </div>
  `,
})
export class SiteVisitsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);

  protected readonly todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  protected readonly tab = signal<'today' | 'upcoming' | 'completed' | 'all'>('all');
  protected readonly selectedDate = signal('');
  protected readonly visits = signal<SiteVisitItem[]>([]);
  protected readonly leads = signal<LeadItem[]>([]);
  protected readonly properties = signal<PropertyItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly scheduleOpen = signal(false);
  protected readonly completeOpen = signal(false);

  protected search = '';
  protected scheduleForm = {
    leadId: 0,
    propertyId: 0,
    agentId: null as number | null,
    scheduledAt: new Date(Date.now() + 3600_000 * 4).toISOString().slice(0, 16),
    pickupRequired: false,
  };
  protected completeForm = {
    visitStatus: 'Completed',
    buyerInterest: 'Warm',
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
    this.scheduleForm.leadId = this.leads()[0]?.id ?? 0;
    this.scheduleForm.propertyId = this.properties()[0]?.id ?? 0;
    this.scheduleForm.agentId = this.users()[0]?.id ?? null;
    this.scheduleOpen.set(true);
  }

  protected saveSchedule(): void {
    this.api.scheduleSiteVisit({
      ...this.scheduleForm,
      scheduledAt: new Date(this.scheduleForm.scheduledAt).toISOString(),
    }).subscribe({
      next: () => {
        this.toast.success('Site visit scheduled');
        this.scheduleOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to schedule visit'),
    });
  }

  protected openComplete(v: SiteVisitItem): void {
    this.activeVisitId = v.id;
    this.completeForm = { visitStatus: 'Completed', buyerInterest: v.buyerInterest || 'Warm', feedbackNotes: v.feedbackNotes || '', nextFollowupAt: '' };
    this.completeOpen.set(true);
  }

  protected submitComplete(): void {
    this.api.completeSiteVisit(this.activeVisitId, {
      visitStatus: this.completeForm.visitStatus,
      buyerInterest: this.completeForm.buyerInterest,
      feedbackNotes: this.completeForm.feedbackNotes,
      nextFollowupAt: this.completeForm.nextFollowupAt ? new Date(this.completeForm.nextFollowupAt).toISOString() : null,
    }).subscribe({
      next: () => {
        this.toast.success('Site visit feedback logged');
        this.completeOpen.set(false);
        this.load();
      },
    });
  }

  protected remove(v: SiteVisitItem): void {
    if (!confirm(`Delete site visit ${v.visitCode}?`)) return;
    this.api.deleteSiteVisit(v.id).subscribe({
      next: () => {
        this.toast.success('Site visit removed');
        this.load();
      },
    });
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
}
