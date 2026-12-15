import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { PermissionService } from '../../core/services/permission.service';
import {
  type ContactItem,
  type DealItem,
  type LeadItem,
  type PropertyItem,
  RealEstateApiService,
  type UserListItem,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';
import { DEAL_PIPELINE_STAGES } from './token-receipt-pdf.config';

@Component({
  selector: 'app-deals',
  standalone: true,
  imports: [FormsModule, RouterLink, CrmModalComponent],
  styleUrl: './deals.component.scss',
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Bookings &amp; Closures</p>
          <h1 class="re-title">Deals &amp; Bookings</h1>
          <p class="re-sub">Track token payments, agreements, home loan processing, registration, and agency commission.</p>
        </div>
        <div class="re-actions">
          <div class="re-tabs">
            <button type="button" class="re-tab" [class.is-active]="viewMode() === 'board'" (click)="viewMode.set('board')">Kanban Board</button>
            <button type="button" class="re-tab" [class.is-active]="viewMode() === 'table'" (click)="viewMode.set('table')">Table</button>
          </div>
          @if (perms.has('deals.create')) {
            <button type="button" class="leads__btn leads__btn--solid" (click)="openCreate()">+ New Booking</button>
          }
        </div>
      </header>

      <section class="card leads__toolbar">
        <label class="leads__search">
          <input class="leads__input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search booking number, title, property..." />
        </label>
        <select class="leads__filter-select" [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">All Stages</option>
          @for (st of stages; track st) { <option [value]="st">{{ st }}</option> }
        </select>
      </section>

      @if (viewMode() === 'board') {
        <div class="deal-pipeline" aria-label="Deal pipeline board">
          <div class="deal-pipeline__board">
            @for (stage of stages; track stage) {
              <section class="deal-pipeline__column card">
                <header class="deal-pipeline__column-head">
                  <h2 class="deal-pipeline__column-title">{{ stage }}</h2>
                  <span class="deal-pipeline__column-count">{{ (dealsByStage().get(stage) ?? []).length }}</span>
                </header>
                <div class="deal-pipeline__cards">
                  @for (d of dealsByStage().get(stage) ?? []; track d.id) {
                    <article class="deal-pipeline__card">
                      <a class="deal-pipeline__card-title" [routerLink]="['/deals', d.id]">{{ d.dealNumber }} · {{ d.title }}</a>
                      <p class="deal-pipeline__card-org">{{ d.propertyTitle || 'Property' }} · {{ d.buyerName }}</p>
                      <dl class="deal-pipeline__meta">
                        <div class="deal-pipeline__meta-row"><dt>Agreed</dt><dd><strong>{{ formatInr(d.agreedPrice) }}</strong></dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Token</dt><dd>{{ formatInr(d.tokenAmount) }}</dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Comm.</dt><dd>{{ formatInr(d.commissionAmount) }} ({{ d.commissionStatus }})</dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Advisor</dt><dd>{{ d.dealOwnerName }}</dd></div>
                      </dl>
                      <label class="deal-pipeline__stage-label">
                        <span class="deal-pipeline__stage-caption">Move Stage</span>
                        <select class="deal-pipeline__stage-select" [ngModel]="d.status" (ngModelChange)="changeStage(d, $event)">
                          @for (opt of stages; track opt) { <option [value]="opt">{{ opt }}</option> }
                        </select>
                      </label>
                    </article>
                  } @empty {
                    <p class="deal-pipeline__empty">No bookings in {{ stage }}.</p>
                  }
                </div>
              </section>
            }
          </div>
        </div>
      } @else {
        <section class="card leads__table-wrap">
          <div class="leads__scroll">
            <table class="leads__table leads__table--sticky">
              <thead>
                <tr>
                  <th>Booking #</th>
                  <th>Title / Buyer</th>
                  <th>Property</th>
                  <th>Agreed Price</th>
                  <th>Token Paid</th>
                  <th>Commission</th>
                  <th>Stage</th>
                  <th>Advisor</th>
                </tr>
              </thead>
              <tbody>
                @for (d of deals(); track d.id) {
                  <tr>
                    <td><a [routerLink]="['/deals', d.id]" class="leads__name-link">{{ d.dealNumber }}</a></td>
                    <td>
                      <a [routerLink]="['/deals', d.id]" class="leads__name-link">{{ d.title }}</a>
                      <div class="text-xs" style="color: var(--text-muted)">{{ d.buyerName }} · {{ d.buyerMobile }}</div>
                    </td>
                    <td>{{ d.propertyTitle || '—' }} <span class="text-xs" style="color: var(--text-muted)">({{ d.locality }})</span></td>
                    <td><strong>{{ formatInr(d.agreedPrice) }}</strong></td>
                    <td>{{ formatInr(d.tokenAmount) }}</td>
                    <td>{{ formatInr(d.commissionAmount) }} <span class="leads__tag leads__tag--muted">{{ d.commissionStatus }}</span></td>
                    <td>
                      <select class="leads__status-select" [ngModel]="d.status" (ngModelChange)="changeStage(d, $event)">
                        @for (opt of stages; track opt) { <option [value]="opt">{{ opt }}</option> }
                      </select>
                    </td>
                    <td>{{ d.dealOwnerName }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      <app-crm-modal [open]="modalOpen()" title="New Property Booking / Deal" size="lg" (dismiss)="modalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="save()">
          <label class="re-field re-field--full">
            <span class="re-label">Booking Title *</span>
            <input class="re-control" [(ngModel)]="form.title" name="title" required placeholder="e.g. Panchshil Towers 3 BHK - Sneha Joshi" />
          </label>
          <label class="re-field">
            <span class="re-label">Property *</span>
            <select class="re-control" [(ngModel)]="form.propertyId" name="propertyId" (ngModelChange)="onPropertyPick($event)">
              <option [ngValue]="null">Select Property</option>
              @for (p of properties(); track p.id) { <option [ngValue]="p.id">{{ p.propertyCode }} · {{ p.title }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Buyer Lead</span>
            <select class="re-control" [(ngModel)]="form.leadId" name="leadId">
              <option [ngValue]="null">None</option>
              @for (l of leads(); track l.id) { <option [ngValue]="l.id">{{ l.leadCode }} · {{ l.fullName }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Buyer Contact</span>
            <select class="re-control" [(ngModel)]="form.buyerContactId" name="buyerContactId">
              <option [ngValue]="null">None</option>
              @for (c of contacts(); track c.id) { <option [ngValue]="c.id">{{ c.fullName }} ({{ c.mobile }})</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Deal Advisor</span>
            <select class="re-control" [(ngModel)]="form.dealOwnerId" name="dealOwnerId">
              <option [ngValue]="null">Unassigned</option>
              @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Agreed Price (₹) *</span>
            <input type="number" class="re-control" [(ngModel)]="form.agreedPrice" name="agreedPrice" required />
          </label>
          <label class="re-field">
            <span class="re-label">Token Amount Paid (₹)</span>
            <input type="number" class="re-control" [(ngModel)]="form.tokenAmount" name="tokenAmount" />
          </label>
          <label class="re-field">
            <span class="re-label">Token Payment Mode</span>
            <select class="re-control" [(ngModel)]="form.tokenPaymentMode" name="tokenPaymentMode">
              <option value="RTGS">RTGS / NEFT</option>
              <option value="Cheque">Cheque</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Commission (%)</span>
            <input type="number" step="0.1" class="re-control" [(ngModel)]="form.commissionPercent" name="commissionPercent" />
          </label>
          <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="modalOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Create Booking</button>
          </div>
        </form>
      </app-crm-modal>
    </div>
  `,
})
export class DealsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  protected readonly perms = inject(PermissionService);

  protected readonly stages = DEAL_PIPELINE_STAGES;
  protected readonly viewMode = signal<'board' | 'table'>('board');
  protected readonly deals = signal<DealItem[]>([]);
  protected readonly properties = signal<PropertyItem[]>([]);
  protected readonly leads = signal<LeadItem[]>([]);
  protected readonly contacts = signal<ContactItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly modalOpen = signal(false);

  protected search = '';
  protected statusFilter = '';

  protected form = {
    title: '',
    propertyId: null as number | null,
    leadId: null as number | null,
    buyerContactId: null as number | null,
    dealOwnerId: null as number | null,
    agreedPrice: 0,
    tokenAmount: 0,
    tokenPaymentMode: 'RTGS',
    commissionPercent: 2.0,
    status: 'Token Paid',
  };

  protected readonly dealsByStage = computed(() => {
    const map = new Map<string, DealItem[]>();
    for (const s of this.stages) map.set(s, []);
    for (const d of this.deals()) {
      const list = map.get(d.status) ?? map.get(this.stages[0])!;
      list.push(d);
    }
    return map;
  });

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'deal') {
        this.createFlow.clearActiveKind();
        this.openCreate();
      }
    });
  }

  ngOnInit(): void {
    this.load();
    this.api.getProperties().subscribe({ next: (p) => this.properties.set(p) });
    this.api.getLeads().subscribe({ next: (l) => this.leads.set(l) });
    this.api.getContacts().subscribe({ next: (c) => this.contacts.set(c) });
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u) });
  }

  protected load(): void {
    this.api.getDeals({ search: this.search, status: this.statusFilter }).subscribe({ next: (rows) => this.deals.set(rows) });
  }

  protected openCreate(): void {
    this.form = {
      title: '',
      propertyId: this.properties()[0]?.id ?? null,
      leadId: this.leads()[0]?.id ?? null,
      buyerContactId: null,
      dealOwnerId: this.users()[0]?.id ?? null,
      agreedPrice: this.properties()[0]?.askingPrice ?? 0,
      tokenAmount: 500000,
      tokenPaymentMode: 'RTGS',
      commissionPercent: 2.0,
      status: 'Token Paid',
    };
    this.modalOpen.set(true);
  }

  protected onPropertyPick(pid: number | null): void {
    const prop = this.properties().find((p) => p.id === pid);
    if (prop) this.form.agreedPrice = prop.askingPrice;
  }

  protected save(): void {
    if (!this.form.title.trim()) return;
    this.api.createDeal(this.form).subscribe({
      next: () => {
        this.toast.success('Booking created & property status synced');
        this.modalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to create booking'),
    });
  }

  protected changeStage(d: DealItem, nextStage: string): void {
    let lostReason: string | undefined;
    if (nextStage === 'Lost') {
      const reason = prompt('Enter reason for Lost deal:');
      if (!reason || !reason.trim()) {
        this.load();
        return;
      }
      lostReason = reason.trim();
    }
    this.api.updateDealStage(d.id, nextStage, lostReason).subscribe({
      next: () => {
        this.toast.success(`Booking moved to ${nextStage}`);
        this.load();
      },
      error: () => this.load(),
    });
  }

  protected formatInr(v: number): string {
    return formatIndianCurrency(v);
  }
}
