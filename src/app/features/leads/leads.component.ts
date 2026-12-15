import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { PermissionService } from '../../core/services/permission.service';
import { type LeadItem, RealEstateApiService, type UserListItem } from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';

@Component({
  selector: 'app-leads',
  standalone: true,
  imports: [FormsModule, RouterLink, CrmModalComponent],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Pipeline</p>
          <h1 class="re-title">Buyer Leads</h1>
          <p class="re-sub">Qualify Meta, WhatsApp, portal, and walk-in buyer inquiries with inline status &amp; advisor routing.</p>
        </div>
        <div class="re-actions">
          @if (perms.has('leads.import') || perms.has('leads.create')) {
            <label class="leads__btn leads__btn--ghost cursor-pointer">
              Import CSV/XLSX
              <input type="file" accept=".csv,.xlsx,.xls" class="hidden" (change)="onImportFile($event)" />
            </label>
          }
          @if (perms.has('leads.export') || perms.has('leads.view')) {
            <a class="leads__btn leads__btn--ghost" [href]="exportUrl('xlsx')" target="_blank">Export XLSX</a>
          }
          @if (perms.has('leads.create')) {
            <button type="button" class="leads__btn leads__btn--solid" (click)="openCreate()">+ Add Buyer Lead</button>
          }
        </div>
      </header>

      <section class="card leads__toolbar">
        <label class="leads__search">
          <input class="leads__input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search buyer name, mobile, location, campaign..." />
        </label>
        <select class="leads__filter-select" [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">All Statuses</option>
          @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
        </select>
        <select class="leads__filter-select" [(ngModel)]="sourceFilter" (ngModelChange)="load()">
          <option value="">All Sources</option>
          @for (s of sources; track s) { <option [value]="s">{{ s }}</option> }
        </select>
        <select class="leads__filter-select" [(ngModel)]="lookingForFilter" (ngModelChange)="load()">
          <option value="">Buy / Rent</option>
          <option value="Buy">Buy</option>
          <option value="Rent">Rent</option>
        </select>
      </section>

      <section class="card leads__table-wrap">
        <div class="leads__scroll">
          <table class="leads__table leads__table--sticky">
            <thead>
              <tr>
                <th>ID</th>
                <th>Buyer</th>
                <th>Requirement</th>
                <th>Budget</th>
                <th>Source</th>
                <th>Status</th>
                <th>Advisor</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (l of items(); track l.id) {
                <tr>
                  <td><span class="leads__tag leads__tag--muted">{{ l.leadCode }}</span></td>
                  <td>
                    <a [routerLink]="['/leads', l.id]" class="leads__name-link">{{ l.fullName || l.mobile }}</a>
                    <div class="text-xs" style="color: var(--text-muted)">{{ l.mobile }} @if (l.email) { · {{ l.email }} }</div>
                  </td>
                  <td>
                    <div>{{ l.lookingFor }} · {{ l.preferredPropertyType || 'Any' }} {{ l.preferredBhk }}</div>
                    <div class="text-xs" style="color: var(--text-muted)">{{ l.preferredLocations || 'Any locality' }}</div>
                  </td>
                  <td>{{ formatBudget(l.budgetMin, l.budgetMax) }}</td>
                  <td>
                    <span class="leads__tag leads__tag--accent">{{ l.leadSource }}</span>
                    @if (l.campaignName) {
                      <div class="text-xs mt-0.5" style="color: var(--text-muted)">{{ l.campaignName }}</div>
                    }
                  </td>
                  <td>
                    <select class="leads__status-select" [ngModel]="l.status" (ngModelChange)="onStatusChange(l, $event)">
                      @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
                    </select>
                  </td>
                  <td>
                    <select class="leads__owner-select" [ngModel]="l.leadOwnerId" (ngModelChange)="onOwnerChange(l, $event)">
                      <option [ngValue]="null">Unassigned</option>
                      @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
                    </select>
                  </td>
                  <td>
                    <div class="flex gap-2">
                      <a [routerLink]="['/leads', l.id]" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem">View</a>
                      @if (perms.has('leads.edit')) {
                        <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem" (click)="openEdit(l)">Edit</button>
                      }
                      @if (perms.has('leads.delete')) {
                        <button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="remove(l)">Delete</button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="text-center p-6" style="color: var(--text-muted)">No buyer leads found.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <app-crm-modal [open]="modalOpen()" [title]="editingId() ? 'Edit Buyer Lead' : 'New Buyer Lead'" size="lg" (dismiss)="modalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="save()">
          <label class="re-field">
            <span class="re-label">First Name *</span>
            <input class="re-control" [(ngModel)]="form.firstName" name="firstName" required />
          </label>
          <label class="re-field">
            <span class="re-label">Last Name</span>
            <input class="re-control" [(ngModel)]="form.lastName" name="lastName" />
          </label>
          <label class="re-field">
            <span class="re-label">Mobile *</span>
            <input class="re-control" [(ngModel)]="form.mobile" name="mobile" required />
          </label>
          <label class="re-field">
            <span class="re-label">Email</span>
            <input class="re-control" [(ngModel)]="form.email" name="email" />
          </label>
          <label class="re-field">
            <span class="re-label">Looking For</span>
            <select class="re-control" [(ngModel)]="form.lookingFor" name="lookingFor">
              <option value="Buy">Buy</option>
              <option value="Rent">Rent</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Preferred Property Type</span>
            <select class="re-control" [(ngModel)]="form.preferredPropertyType" name="preferredPropertyType">
              <option value="">Any</option>
              <option value="Flat">Flat</option>
              <option value="Plot">Plot</option>
              <option value="Villa">Villa</option>
              <option value="Commercial">Commercial</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Preferred Locations</span>
            <input class="re-control" [(ngModel)]="form.preferredLocations" name="preferredLocations" placeholder="e.g. Baner, Kharadi" />
          </label>
          <label class="re-field">
            <span class="re-label">Preferred BHK</span>
            <input class="re-control" [(ngModel)]="form.preferredBhk" name="preferredBhk" placeholder="2 BHK / 3 BHK" />
          </label>
          <label class="re-field">
            <span class="re-label">Budget Min (₹)</span>
            <input type="number" class="re-control" [(ngModel)]="form.budgetMin" name="budgetMin" />
          </label>
          <label class="re-field">
            <span class="re-label">Budget Max (₹)</span>
            <input type="number" class="re-control" [(ngModel)]="form.budgetMax" name="budgetMax" />
          </label>
          <label class="re-field">
            <span class="re-label">Lead Source</span>
            <select class="re-control" [(ngModel)]="form.leadSource" name="leadSource">
              @for (s of sources; track s) { <option [value]="s">{{ s }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Campaign Name</span>
            <input class="re-control" [(ngModel)]="form.campaignName" name="campaignName" />
          </label>
          <label class="re-field">
            <span class="re-label">Status</span>
            <select class="re-control" [(ngModel)]="form.status" name="status">
              @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Assigned Advisor</span>
            <select class="re-control" [(ngModel)]="form.leadOwnerId" name="leadOwnerId">
              <option [ngValue]="null">Unassigned</option>
              @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
            </select>
          </label>
          @if (form.status === 'Lost') {
            <label class="re-field re-field--full">
              <span class="re-label">Lost Reason *</span>
              <input class="re-control" [(ngModel)]="form.lostReason" name="lostReason" required placeholder="Budget mismatch, bought elsewhere, etc." />
            </label>
          }
          <label class="re-field re-field--full">
            <span class="re-label">Notes</span>
            <textarea class="re-control" rows="2" [(ngModel)]="form.notes" name="notes"></textarea>
          </label>
          <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="modalOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Save Lead</button>
          </div>
        </form>
      </app-crm-modal>

      <app-crm-modal [open]="lostModalOpen()" title="Mark Lead as Lost" size="sm" (dismiss)="lostModalOpen.set(false)">
        <div class="grid gap-3">
          <p class="text-sm" style="color: var(--text-muted)">Please provide a reason for marking this buyer lead as Lost.</p>
          <input class="re-control" [(ngModel)]="lostReasonInput" placeholder="e.g. Budget mismatch / Bought elsewhere" />
          <div class="flex justify-end gap-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="lostModalOpen.set(false)">Cancel</button>
            <button type="button" class="leads__btn leads__btn--solid" (click)="confirmLost()">Confirm Lost</button>
          </div>
        </div>
      </app-crm-modal>
    </div>
  `,
})
export class LeadsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  protected readonly perms = inject(PermissionService);

  protected readonly statuses = ['New', 'Contacted', 'Qualified', 'Visit Scheduled', 'Visit Done', 'Negotiating', 'Converted', 'Lost'];
  protected readonly sources = ['Meta', 'WhatsApp', 'Walk-in', 'Portal', 'Referral', 'Manual'];

  protected readonly items = signal<LeadItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly modalOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly lostModalOpen = signal(false);

  protected search = '';
  protected statusFilter = '';
  protected sourceFilter = '';
  protected lookingForFilter = '';

  protected form = this.emptyForm();
  protected lostReasonInput = '';
  private pendingLostLead: LeadItem | null = null;

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'lead') {
        this.createFlow.clearActiveKind();
        this.openCreate();
      }
    });
  }

  ngOnInit(): void {
    this.load();
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u), error: () => {} });
  }

  protected load(): void {
    this.api.getLeads({
      search: this.search,
      status: this.statusFilter,
      leadSource: this.sourceFilter,
      lookingFor: this.lookingForFilter,
    }).subscribe({ next: (rows) => this.items.set(rows) });
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.modalOpen.set(true);
  }

  protected openEdit(l: LeadItem): void {
    this.editingId.set(l.id);
    this.form = {
      firstName: l.firstName,
      lastName: l.lastName,
      mobile: l.mobile,
      email: l.email,
      lookingFor: l.lookingFor,
      preferredPropertyType: l.preferredPropertyType,
      preferredLocations: l.preferredLocations,
      budgetMin: l.budgetMin ?? null,
      budgetMax: l.budgetMax ?? null,
      preferredBhk: l.preferredBhk,
      leadSource: l.leadSource,
      campaignName: l.campaignName,
      status: l.status,
      lostReason: l.lostReason,
      leadOwnerId: l.leadOwnerId ?? null,
      notes: l.notes,
    };
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (this.form.status === 'Lost' && !this.form.lostReason.trim()) {
      this.toast.error('Lost reason is mandatory');
      return;
    }
    const id = this.editingId();
    const req$ = id ? this.api.updateLead(id, this.form) : this.api.createLead(this.form);
    req$.subscribe({
      next: () => {
        this.toast.success(id ? 'Lead updated' : 'Buyer lead created');
        this.modalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to save lead'),
    });
  }

  protected onStatusChange(l: LeadItem, nextStatus: string): void {
    if (nextStatus === 'Lost') {
      this.pendingLostLead = l;
      this.lostReasonInput = l.lostReason || '';
      this.lostModalOpen.set(true);
      return;
    }
    this.api.updateLeadStatus(l.id, nextStatus).subscribe({
      next: () => {
        this.toast.success(`Status updated to ${nextStatus}`);
        this.load();
      },
      error: () => this.load(),
    });
  }

  protected confirmLost(): void {
    if (!this.pendingLostLead || !this.lostReasonInput.trim()) {
      this.toast.error('Please enter a lost reason');
      return;
    }
    this.api.updateLeadStatus(this.pendingLostLead.id, 'Lost', this.lostReasonInput.trim()).subscribe({
      next: () => {
        this.lostModalOpen.set(false);
        this.pendingLostLead = null;
        this.toast.success('Lead marked as Lost');
        this.load();
      },
    });
  }

  protected onOwnerChange(l: LeadItem, ownerId: number | null): void {
    this.api.assignLeadOwner(l.id, ownerId).subscribe({
      next: () => {
        this.toast.success('Advisor assigned');
        this.load();
      },
    });
  }

  protected onImportFile(ev: Event): void {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.api.importLeads(file).subscribe({
      next: (r) => {
        this.toast.success(`Imported ${r.imported} leads (${r.skipped} skipped)`);
        this.load();
      },
      error: () => this.toast.error('Import failed'),
    });
  }

  protected exportUrl(fmt: 'xlsx' | 'csv'): string {
    return this.api.exportLeadsUrl(fmt, this.auth.user()?.id ?? '');
  }

  protected remove(l: LeadItem): void {
    if (!confirm(`Delete lead ${l.fullName || l.mobile}?`)) return;
    this.api.deleteLead(l.id).subscribe({
      next: () => {
        this.toast.success('Lead deleted');
        this.load();
      },
    });
  }

  protected formatBudget(min?: number | null, max?: number | null): string {
    if (!min && !max) return '—';
    return `${min ? formatIndianCurrency(min) : 'Any'} - ${max ? formatIndianCurrency(max) : 'Any'}`;
  }

  private emptyForm() {
    return {
      firstName: '',
      lastName: '',
      mobile: '',
      email: '',
      lookingFor: 'Buy',
      preferredPropertyType: '',
      preferredLocations: '',
      budgetMin: null as number | null,
      budgetMax: null as number | null,
      preferredBhk: '',
      leadSource: 'Manual',
      campaignName: '',
      status: 'New',
      lostReason: '',
      leadOwnerId: null as number | null,
      notes: '',
    };
  }
}
