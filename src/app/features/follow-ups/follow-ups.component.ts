import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import {
  type DealItem,
  type FollowUpTaskItem,
  type LeadItem,
  RealEstateApiService,
  type SiteVisitItem,
  type UserListItem,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';

@Component({
  selector: 'app-follow-ups',
  standalone: true,
  imports: [FormsModule, RouterLink, CrmModalComponent],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Reminders &amp; SLA</p>
          <h1 class="re-title">Follow-ups &amp; Tasks</h1>
          <p class="re-sub">Callback reminders and overdue SLA alerts linked to buyer leads, site visits, and bookings.</p>
        </div>
        <div class="re-actions">
          <button type="button" class="leads__btn leads__btn--solid" (click)="openCreate()">+ Add Follow-up</button>
        </div>
      </header>

      <section class="card leads__toolbar">
        <div class="re-tabs">
          <button type="button" class="re-tab" [class.is-active]="filter() === 'all'" (click)="setFilter('all')">All</button>
          <button type="button" class="re-tab" [class.is-active]="filter() === 'pending'" (click)="setFilter('pending')">Pending</button>
          <button type="button" class="re-tab" [class.is-active]="filter() === 'today'" (click)="setFilter('today')">Today</button>
          <button type="button" class="re-tab" [class.is-active]="filter() === 'overdue'" (click)="setFilter('overdue')">Overdue</button>
          <button type="button" class="re-tab" [class.is-active]="filter() === 'completed'" (click)="setFilter('completed')">Completed</button>
        </div>
      </section>

      <section class="card leads__table-wrap">
        <div class="leads__scroll">
          <table class="leads__table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Type / Priority</th>
                <th>Linked Entity</th>
                <th>Due At</th>
                <th>Advisor</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (t of tasks(); track t.id) {
                <tr>
                  <td>
                    <strong>{{ t.title }}</strong>
                    @if (t.description) {
                      <div class="text-xs" style="color: var(--text-muted)">{{ t.description }}</div>
                    }
                  </td>
                  <td>
                    <span>{{ t.taskType }}</span>
                    <span class="leads__tag leads__tag--muted ml-1">{{ t.priority }}</span>
                  </td>
                  <td>
                    @if (t.relatedLeadId) {
                      <a [routerLink]="['/leads', t.relatedLeadId]" class="leads__name-link">Lead: {{ t.relatedLeadName }}</a>
                    } @else if (t.relatedDealId) {
                      <a [routerLink]="['/deals', t.relatedDealId]" class="leads__name-link">Deal: {{ t.relatedDealNumber }}</a>
                    } @else if (t.relatedVisitCode) {
                      <span>Visit: {{ t.relatedVisitCode }}</span>
                    } @else {
                      <span>—</span>
                    }
                  </td>
                  <td>
                    <div>{{ formatDate(t.dueAt) }}</div>
                    @if (t.isOverdue) { <span class="leads__tag leads__tag--bad">Overdue SLA</span> }
                  </td>
                  <td>{{ t.assigneeName }}</td>
                  <td>
                    <span class="leads__tag" [class]="t.status === 'Completed' ? 'leads__tag--ok' : 'leads__tag--warn'">{{ t.status }}</span>
                  </td>
                  <td>
                    <div class="flex gap-2">
                      @if (t.status !== 'Completed') {
                        <button type="button" class="leads__btn leads__btn--solid" style="padding: 0.25rem 0.6rem" (click)="markDone(t)">Done</button>
                      }
                      <button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="remove(t)">Delete</button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center p-6" style="color: var(--text-muted)">No follow-ups in this view.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <app-crm-modal [open]="modalOpen()" title="New Follow-up / Reminder" size="md" (dismiss)="modalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="save()">
          <label class="re-field re-field--full">
            <span class="re-label">Title *</span>
            <input class="re-control" [(ngModel)]="form.title" name="title" required placeholder="e.g. Follow up on token cheque" />
          </label>
          <label class="re-field">
            <span class="re-label">Type</span>
            <select class="re-control" [(ngModel)]="form.taskType" name="taskType">
              <option value="Callback">Callback</option>
              <option value="Site Visit Follow-up">Site Visit Follow-up</option>
              <option value="Document Collection">Document Collection</option>
              <option value="Payment Reminder">Payment Reminder</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Priority</span>
            <select class="re-control" [(ngModel)]="form.priority" name="priority">
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Due Date &amp; Time *</span>
            <input type="datetime-local" class="re-control" [(ngModel)]="form.dueAt" name="dueAt" required />
          </label>
          <label class="re-field">
            <span class="re-label">Assign Advisor</span>
            <select class="re-control" [(ngModel)]="form.assigneeUserId" name="assigneeUserId">
              <option [ngValue]="null">Unassigned</option>
              @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Link Buyer Lead</span>
            <select class="re-control" [(ngModel)]="form.relatedLeadId" name="relatedLeadId">
              <option [ngValue]="null">None</option>
              @for (l of leads(); track l.id) { <option [ngValue]="l.id">{{ l.leadCode }} · {{ l.fullName }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Link Booking / Deal</span>
            <select class="re-control" [(ngModel)]="form.relatedDealId" name="relatedDealId">
              <option [ngValue]="null">None</option>
              @for (d of deals(); track d.id) { <option [ngValue]="d.id">{{ d.dealNumber }} · {{ d.title }}</option> }
            </select>
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Link Site Visit</span>
            <select class="re-control" [(ngModel)]="form.relatedSiteVisitId" name="relatedSiteVisitId">
              <option [ngValue]="null">None</option>
              @for (v of visits(); track v.id) { <option [ngValue]="v.id">{{ v.visitCode }} · {{ v.leadName }}</option> }
            </select>
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Notes</span>
            <textarea class="re-control" rows="2" [(ngModel)]="form.description" name="description"></textarea>
          </label>
          <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="modalOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Create Follow-up</button>
          </div>
        </form>
      </app-crm-modal>
    </div>
  `,
})
export class FollowUpsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);

  protected readonly filter = signal<'all' | 'pending' | 'today' | 'overdue' | 'completed'>('all');
  protected readonly tasks = signal<FollowUpTaskItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly leads = signal<LeadItem[]>([]);
  protected readonly deals = signal<DealItem[]>([]);
  protected readonly visits = signal<SiteVisitItem[]>([]);
  protected readonly modalOpen = signal(false);

  protected form = {
    title: '',
    description: '',
    taskType: 'Callback',
    priority: 'Medium',
    dueAt: new Date(Date.now() + 3600_000 * 2).toISOString().slice(0, 16),
    assigneeUserId: null as number | null,
    relatedLeadId: null as number | null,
    relatedDealId: null as number | null,
    relatedSiteVisitId: null as number | null,
  };

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'follow-up') {
        this.createFlow.clearActiveKind();
        this.openCreate();
      }
    });
  }

  ngOnInit(): void {
    this.load();
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u) });
    this.api.getLeads().subscribe({ next: (l) => this.leads.set(l) });
    this.api.getDeals().subscribe({ next: (d) => this.deals.set(d) });
    this.api.getSiteVisits('all').subscribe({ next: (v) => this.visits.set(v) });
  }

  protected setFilter(f: 'all' | 'pending' | 'today' | 'overdue' | 'completed'): void {
    this.filter.set(f);
    this.load();
  }

  protected load(): void {
    this.api.getTasks(this.filter()).subscribe({ next: (rows) => this.tasks.set(rows) });
  }

  protected openCreate(): void {
    this.form.assigneeUserId = this.users()[0]?.id ?? null;
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (!this.form.title.trim()) return;
    this.api.createTask({
      ...this.form,
      dueAt: new Date(this.form.dueAt).toISOString(),
    }).subscribe({
      next: () => {
        this.toast.success('Follow-up scheduled');
        this.modalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to schedule follow-up'),
    });
  }

  protected markDone(t: FollowUpTaskItem): void {
    this.api.completeTask(t.id).subscribe({
      next: () => {
        this.toast.success('Follow-up completed');
        this.load();
      },
    });
  }

  protected remove(t: FollowUpTaskItem): void {
    if (!confirm(`Delete follow-up "${t.title}"?`)) return;
    this.api.deleteTask(t.id).subscribe({
      next: () => {
        this.toast.success('Follow-up deleted');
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
}
