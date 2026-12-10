import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { PermissionService } from '../../core/services/permission.service';
import {
  type ContactItem,
  type PropertyItem,
  RealEstateApiService,
  type UserListItem,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';

@Component({
  selector: 'app-properties',
  standalone: true,
  imports: [FormsModule, RouterLink, CrmModalComponent],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Inventory</p>
          <h1 class="re-title">Properties</h1>
          <p class="re-sub">Manage plots, flats, villas, and commercial spaces with RERA specs and buyer matching.</p>
        </div>
        <div class="re-actions">
          <div class="re-tabs">
            <button type="button" class="re-tab" [class.is-active]="viewMode() === 'list'" (click)="viewMode.set('list')">List</button>
            <button type="button" class="re-tab" [class.is-active]="viewMode() === 'grid'" (click)="viewMode.set('grid')">Cards</button>
          </div>
          @if (perms.has('properties.create')) {
            <button type="button" class="leads__btn leads__btn--solid" (click)="openCreate()">+ Add Property</button>
          }
        </div>
      </header>

      <section class="card leads__toolbar">
        <label class="leads__search">
          <input class="leads__input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search title, code, project, locality..." />
        </label>
        <input class="leads__filter-select" style="width: 8.5rem; padding-right: 0.6rem" [(ngModel)]="city" (ngModelChange)="load()" placeholder="City" />
        <select class="leads__filter-select" [(ngModel)]="propertyType" (ngModelChange)="load()">
          <option value="">All Types</option>
          <option value="Flat">Flat</option>
          <option value="Plot">Plot</option>
          <option value="Villa">Villa</option>
          <option value="Commercial">Commercial</option>
        </select>
        <select class="leads__filter-select" [(ngModel)]="transactionType" (ngModelChange)="load()">
          <option value="">Buy / Rent</option>
          <option value="Buy">Buy</option>
          <option value="Rent">Rent</option>
        </select>
        <select class="leads__filter-select" [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">All Status</option>
          <option value="Available">Available</option>
          <option value="Hold">Hold</option>
          <option value="Sold">Sold</option>
          <option value="Rented">Rented</option>
        </select>
        <input type="number" class="leads__filter-select" style="width: 7.5rem; padding-right: 0.5rem" [(ngModel)]="maxBudget" (ngModelChange)="load()" placeholder="Max ₹" />
      </section>

      @if (loading()) {
        <div class="card p-8 text-center text-sm" style="color: var(--text-muted)">Loading properties...</div>
      } @else if (viewMode() === 'list') {
        <section class="card leads__table-wrap">
          <div class="leads__scroll">
            <table class="leads__table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Property Title</th>
                  <th>Type</th>
                  <th>Location</th>
                  <th>Config / Area</th>
                  <th>Asking Price</th>
                  <th>Status</th>
                  <th>Advisor</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (p of items(); track p.id) {
                  <tr>
                    <td><span class="leads__tag leads__tag--muted">{{ p.propertyCode }}</span></td>
                    <td>
                      <a [routerLink]="['/properties', p.id]" class="leads__name-link">{{ p.title }}</a>
                      @if (p.projectName) {
                        <div class="text-xs" style="color: var(--text-muted)">{{ p.projectName }}</div>
                      }
                    </td>
                    <td>{{ p.propertyType }} · {{ p.transactionType }}</td>
                    <td>{{ p.locality }}, {{ p.city }}</td>
                    <td>
                      {{ p.bhkConfig || '—' }}
                      @if (p.carpetAreaSqft || p.plotAreaSqft) {
                        <span class="text-xs" style="color: var(--text-muted)">({{ p.carpetAreaSqft || p.plotAreaSqft }} sq.ft)</span>
                      }
                    </td>
                    <td><strong>{{ formatInr(p.askingPrice) }}</strong></td>
                    <td><span class="leads__tag" [class]="statusClass(p.status)">{{ p.status }}</span></td>
                    <td>{{ p.assignedAgentName || 'Unassigned' }}</td>
                    <td>
                      <div class="flex gap-2">
                        @if (perms.has('properties.edit')) {
                          <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem" (click)="openEdit(p)">Edit</button>
                        }
                        @if (perms.has('properties.delete')) {
                          <button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="remove(p)">Delete</button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="9" class="text-center p-6" style="color: var(--text-muted)">No properties match your filters.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (p of items(); track p.id) {
            <article class="card p-4 flex flex-col gap-3">
              <div class="flex items-start justify-between gap-2">
                <span class="leads__tag leads__tag--muted">{{ p.propertyCode }}</span>
                <span class="leads__tag" [class]="statusClass(p.status)">{{ p.status }}</span>
              </div>
              <div>
                <a [routerLink]="['/properties', p.id]" class="leads__name-link text-base">{{ p.title }}</a>
                <p class="text-xs mt-1" style="color: var(--text-muted)">{{ p.projectName }} · {{ p.locality }}, {{ p.city }}</p>
              </div>
              <div class="flex items-center justify-between text-sm pt-2 border-t" style="border-color: var(--card-border)">
                <span>{{ p.propertyType }} · {{ p.transactionType }} · {{ p.bhkConfig || '-' }}</span>
                <strong>{{ formatInr(p.askingPrice) }}</strong>
              </div>
              <div class="flex items-center justify-between text-xs" style="color: var(--text-muted)">
                <span>RERA: {{ p.reraNumber || 'N/A' }}</span>
                <a [routerLink]="['/properties', p.id]" class="leads__name-link">View Matches &rarr;</a>
              </div>
            </article>
          }
        </div>
      }

      <app-crm-modal [open]="modalOpen()" [title]="editingId() ? 'Edit Property' : 'Add Property'" size="lg" (dismiss)="modalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="save()">
          <label class="re-field re-field--full">
            <span class="re-label">Property Title *</span>
            <input class="re-control" [(ngModel)]="form.title" name="title" required placeholder="e.g. 3 BHK Sky Villa at Panchshil Towers" />
          </label>
          <label class="re-field">
            <span class="re-label">Project / Society Name</span>
            <input class="re-control" [(ngModel)]="form.projectName" name="projectName" />
          </label>
          <label class="re-field">
            <span class="re-label">RERA Number</span>
            <input class="re-control" [(ngModel)]="form.reraNumber" name="reraNumber" />
          </label>
          <label class="re-field">
            <span class="re-label">Property Type</span>
            <select class="re-control" [(ngModel)]="form.propertyType" name="propertyType">
              <option value="Flat">Flat</option>
              <option value="Plot">Plot</option>
              <option value="Villa">Villa</option>
              <option value="Commercial">Commercial</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Transaction Type</span>
            <select class="re-control" [(ngModel)]="form.transactionType" name="transactionType">
              <option value="Buy">Buy</option>
              <option value="Rent">Rent</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Locality</span>
            <input class="re-control" [(ngModel)]="form.locality" name="locality" />
          </label>
          <label class="re-field">
            <span class="re-label">City</span>
            <input class="re-control" [(ngModel)]="form.city" name="city" />
          </label>
          <label class="re-field">
            <span class="re-label">BHK Config</span>
            <input class="re-control" [(ngModel)]="form.bhkConfig" name="bhkConfig" placeholder="2 BHK / 3 BHK / Plot" />
          </label>
          <label class="re-field">
            <span class="re-label">Asking Price (₹) *</span>
            <input type="number" class="re-control" [(ngModel)]="form.askingPrice" name="askingPrice" required />
          </label>
          <label class="re-field">
            <span class="re-label">Carpet Area (sq.ft)</span>
            <input type="number" class="re-control" [(ngModel)]="form.carpetAreaSqft" name="carpetAreaSqft" />
          </label>
          <label class="re-field">
            <span class="re-label">Built-up / Plot Area (sq.ft)</span>
            <input type="number" class="re-control" [(ngModel)]="form.builtupAreaSqft" name="builtupAreaSqft" />
          </label>
          <label class="re-field">
            <span class="re-label">Status</span>
            <select class="re-control" [(ngModel)]="form.status" name="status">
              <option value="Available">Available</option>
              <option value="Hold">Hold</option>
              <option value="Sold">Sold</option>
              <option value="Rented">Rented</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Assigned Advisor</span>
            <select class="re-control" [(ngModel)]="form.assignedAgentId" name="assignedAgentId">
              <option [ngValue]="null">Unassigned</option>
              @for (u of users(); track u.id) {
                <option [ngValue]="u.id">{{ u.fullName }}</option>
              }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Property Owner Contact</span>
            <select class="re-control" [(ngModel)]="form.ownerContactId" name="ownerContactId">
              <option [ngValue]="null">None</option>
              @for (c of owners(); track c.id) {
                <option [ngValue]="c.id">{{ c.fullName }} ({{ c.mobile }})</option>
              }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Pincode</span>
            <input class="re-control" [(ngModel)]="form.pincode" name="pincode" />
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Address / Notes</span>
            <textarea class="re-control" rows="2" [(ngModel)]="form.description" name="description"></textarea>
          </label>
          <div class="re-field re-field--full flex justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="modalOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">{{ editingId() ? 'Save Changes' : 'Create Property' }}</button>
          </div>
        </form>
      </app-crm-modal>
    </div>
  `,
})
export class PropertiesComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  protected readonly perms = inject(PermissionService);

  protected readonly items = signal<PropertyItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly owners = signal<ContactItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly viewMode = signal<'list' | 'grid'>('list');
  protected readonly modalOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected search = '';
  protected city = '';
  protected propertyType = '';
  protected transactionType = '';
  protected statusFilter = '';
  protected maxBudget: number | null = null;

  protected form = this.emptyForm();

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'property') {
        this.createFlow.clearActiveKind();
        this.openCreate();
      }
    });
  }

  ngOnInit(): void {
    this.load();
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u), error: () => {} });
    this.api.getContacts('Property Owner').subscribe({ next: (c) => this.owners.set(c), error: () => {} });
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getProperties({
      search: this.search,
      city: this.city,
      propertyType: this.propertyType,
      transactionType: this.transactionType,
      status: this.statusFilter,
      maxBudget: this.maxBudget ?? undefined,
    }).subscribe({
      next: (rows) => {
        this.items.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.modalOpen.set(true);
  }

  protected openEdit(p: PropertyItem): void {
    this.editingId.set(p.id);
    this.form = {
      title: p.title,
      projectName: p.projectName,
      reraNumber: p.reraNumber,
      propertyType: p.propertyType,
      transactionType: p.transactionType,
      locality: p.locality,
      city: p.city,
      pincode: p.pincode,
      bhkConfig: p.bhkConfig,
      askingPrice: p.askingPrice,
      carpetAreaSqft: p.carpetAreaSqft ?? null,
      builtupAreaSqft: p.builtupAreaSqft ?? null,
      status: p.status,
      assignedAgentId: p.assignedAgentId ?? null,
      ownerContactId: p.ownerContactId ?? null,
      description: p.description,
      isNegotiable: p.isNegotiable,
    };
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (!this.form.title.trim()) return;
    const id = this.editingId();
    const req$ = id ? this.api.updateProperty(id, this.form) : this.api.createProperty(this.form);
    req$.subscribe({
      next: () => {
        this.toast.success(id ? 'Property updated' : 'Property listed');
        this.modalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to save property'),
    });
  }

  protected remove(p: PropertyItem): void {
    if (!confirm(`Delete property "${p.title}"?`)) return;
    this.api.deleteProperty(p.id).subscribe({
      next: () => {
        this.toast.success('Property deleted');
        this.load();
      },
      error: () => this.toast.error('Failed to delete property'),
    });
  }

  protected formatInr(v: number): string {
    return formatIndianCurrency(v);
  }

  protected statusClass(status: string): string {
    if (status === 'Available') return 'leads__tag--ok';
    if (status === 'Hold') return 'leads__tag--warn';
    if (status === 'Sold' || status === 'Rented') return 'leads__tag--accent';
    return 'leads__tag--muted';
  }

  private emptyForm() {
    return {
      title: '',
      projectName: '',
      reraNumber: '',
      propertyType: 'Flat',
      transactionType: 'Buy',
      locality: '',
      city: 'Pune',
      pincode: '',
      bhkConfig: '3 BHK',
      askingPrice: 0,
      carpetAreaSqft: null as number | null,
      builtupAreaSqft: null as number | null,
      status: 'Available',
      assignedAgentId: null as number | null,
      ownerContactId: null as number | null,
      description: '',
      isNegotiable: true,
    };
  }
}
