import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
import {
  classifyDealTransition,
  DEAL_LOST_REASONS,
  getNextSequentialStage,
  getStageOptionState,
  parseDealStageError,
} from './deal-stage-validation.util';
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
                      <p class="deal-pipeline__card-org">
                        {{ d.propertyTitle || 'Property' }} · {{ d.buyerName }}
                        @if (d.sourceVisitCode) {
                          <span class="leads__tag leads__tag--accent ml-1">{{ d.sourceVisitCode }}</span>
                        }
                      </p>

                      <div class="deal-pipeline__readiness">
                        <div class="deal-pipeline__readiness-row">
                          <span
                            class="leads__tag"
                            [class]="(d.verifiedDocsCount ?? 0) >= (d.totalDocsCount || 6) ? 'leads__tag--ok' : 'leads__tag--muted'"
                          >
                            Docs: {{ d.verifiedDocsCount ?? 0 }}/{{ d.totalDocsCount || 6 }}
                          </span>
                          <span>
                            Paid: <strong>{{ formatInr(d.totalAmountPaid ?? 0) }}</strong> / {{ formatInr(d.agreedPrice) }}
                          </span>
                        </div>
                        <div class="deal-pipeline__progress" [title]="'Payment progress: ' + paidPercent(d) + '%'">
                          <div
                            class="deal-pipeline__progress-fill"
                            [class.deal-pipeline__progress-fill--done]="paidPercent(d) >= 100"
                            [style.width.%]="paidPercent(d)"
                          ></div>
                        </div>
                      </div>

                      <dl class="deal-pipeline__meta">
                        <div class="deal-pipeline__meta-row"><dt>Agreed</dt><dd><strong>{{ formatInr(d.agreedPrice) }}</strong></dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Token</dt><dd>{{ formatInr(d.tokenAmount) }}</dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Comm.</dt><dd>{{ formatInr(d.commissionAmount) }} ({{ d.commissionStatus }})</dd></div>
                        <div class="deal-pipeline__meta-row"><dt>Advisor</dt><dd>{{ d.dealOwnerName }}</dd></div>
                      </dl>

                      <label class="deal-pipeline__stage-label">
                        <span class="deal-pipeline__stage-caption">
                          Move Stage
                          @if (nextStageHint(d); as hint) {
                            · <span [title]="hint">{{ hint }}</span>
                          }
                        </span>
                        <select
                          class="deal-pipeline__stage-select"
                          [value]="d.status"
                          (change)="onStageSelectChange(d, $event)"
                        >
                          @for (opt of stages; track opt) {
                            @let optState = optionState(d, opt);
                            <option
                              [value]="opt"
                              [selected]="opt === d.status"
                              [disabled]="optState.disabled"
                              [title]="optState.title"
                            >
                              {{ opt }}{{ optState.disabled ? ' (Locked)' : '' }}
                            </option>
                          }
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
                  <th>Readiness</th>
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
                    <td>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span
                          class="leads__tag"
                          [class]="(d.verifiedDocsCount ?? 0) >= (d.totalDocsCount || 6) ? 'leads__tag--ok' : 'leads__tag--muted'"
                        >
                          Docs: {{ d.verifiedDocsCount ?? 0 }}/{{ d.totalDocsCount || 6 }}
                        </span>
                        <span class="text-xs" style="color: var(--text-muted)">
                          Paid: {{ formatInr(d.totalAmountPaid ?? 0) }} ({{ paidPercent(d) }}%)
                        </span>
                      </div>
                    </td>
                    <td>{{ formatInr(d.commissionAmount) }} <span class="leads__tag leads__tag--muted">{{ d.commissionStatus }}</span></td>
                    <td>
                      <select
                        class="leads__status-select"
                        [value]="d.status"
                        (change)="onStageSelectChange(d, $event)"
                      >
                        @for (opt of stages; track opt) {
                          @let optState = optionState(d, opt);
                          <option
                            [value]="opt"
                            [selected]="opt === d.status"
                            [disabled]="optState.disabled"
                            [title]="optState.title"
                          >
                            {{ opt }}{{ optState.disabled ? ' (Locked)' : '' }}
                          </option>
                        }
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
              @for (p of properties(); track p.id) { <option [ngValue]="p.id">{{ p.propertyCode }} · {{ p.title }} ({{ p.status }})</option> }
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
            <span class="text-xs" style="color: var(--text-muted)">Leave 0 to start in Discussion; &gt; 0 starts in Token Paid.</span>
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

      <!-- Record Booking Token Modal (Discussion -> Token Paid) -->
      <app-crm-modal
        [open]="tokenModalOpen()"
        title="Record Booking Token"
        size="md"
        (dismiss)="closeTokenModal()"
      >
        @if (pendingTransition(); as pt) {
          <form class="re-form-grid" (ngSubmit)="submitTokenModal()">
            <p class="re-field re-field--full text-sm m-0" style="color: var(--text-muted)">
              Moving <strong>{{ pt.deal.dealNumber }}</strong> to <strong>Token Paid</strong> locks the property as <strong>Hold</strong> and verifies the Token Receipt.
            </p>
            <label class="re-field">
              <span class="re-label">Token Amount (₹) *</span>
              <input type="number" min="1" class="re-control" [(ngModel)]="tokenForm.tokenAmount" name="tokenAmount" required />
            </label>
            <label class="re-field">
              <span class="re-label">Payment Mode *</span>
              <select class="re-control" [(ngModel)]="tokenForm.tokenPaymentMode" name="tokenPaymentMode" required>
                <option value="RTGS">RTGS / NEFT</option>
                <option value="Cheque">Cheque</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </select>
            </label>
            <label class="re-field">
              <span class="re-label">Token Paid Date &amp; Time *</span>
              <input type="datetime-local" class="re-control" [(ngModel)]="tokenForm.tokenPaidAt" name="tokenPaidAt" required />
            </label>
            <label class="re-field">
              <span class="re-label">Payment Reference (UTR / Cheque No)</span>
              <input class="re-control" [(ngModel)]="tokenForm.paymentReference" name="paymentReference" placeholder="e.g. RTGS-849201" />
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Notes (Optional)</span>
              <input class="re-control" [(ngModel)]="tokenForm.comment" name="tokenComment" placeholder="Token received from buyer" />
            </label>
            <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="closeTokenModal()" [disabled]="transitionSubmitting()">Cancel</button>
              <button
                type="submit"
                class="leads__btn leads__btn--solid"
                [disabled]="transitionSubmitting() || tokenForm.tokenAmount <= 0 || !tokenForm.tokenPaidAt"
              >
                {{ transitionSubmitting() ? 'Recording...' : 'Confirm Token & Move Stage' }}
              </button>
            </div>
          </form>
        }
      </app-crm-modal>

      <!-- Lost Deal Reason Modal -->
      <app-crm-modal
        [open]="lostModalOpen()"
        title="Mark Booking as Lost"
        size="sm"
        (dismiss)="closeLostModal()"
      >
        @if (pendingTransition(); as pt) {
          <form class="grid gap-3" (ngSubmit)="submitLostModal()">
            <p class="text-sm" style="color: var(--text-muted)">
              Moving <strong>{{ pt.deal.dealNumber }}</strong> ({{ pt.deal.status }} &rarr; Lost). Select a structured reason and add optional audit notes.
            </p>
            <label class="re-field">
              <span class="re-label">Lost Reason *</span>
              <select class="re-control" [(ngModel)]="lostReasonChoice" name="lostReasonChoice" required>
                @for (r of lostReasons; track r) {
                  <option [value]="r">{{ r }}</option>
                }
              </select>
            </label>
            <label class="re-field">
              <span class="re-label">Detailed Notes (Audit Comment)</span>
              <textarea
                class="re-control"
                rows="3"
                [(ngModel)]="transitionComment"
                name="lostComment"
                placeholder="Explain buyer objection, loan rejection reason, etc."
              ></textarea>
            </label>
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="closeLostModal()" [disabled]="transitionSubmitting()">Cancel</button>
              <button type="submit" class="leads__btn leads__btn--danger" [disabled]="transitionSubmitting()">
                {{ transitionSubmitting() ? 'Updating...' : 'Confirm Mark Lost' }}
              </button>
            </div>
          </form>
        }
      </app-crm-modal>

      <!-- Stage Change Reason / Reopen Comment Modal -->
      <app-crm-modal
        [open]="commentModalOpen()"
        [title]="pendingTransition()?.isTerminalReopen ? 'Reopen Terminal Booking' : 'Stage Transition Reason Required'"
        size="sm"
        (dismiss)="closeCommentModal()"
      >
        @if (pendingTransition(); as pt) {
          <form class="grid gap-3" (ngSubmit)="submitCommentModal()">
            <p class="text-sm" style="color: var(--text-muted)">
              Moving <strong>{{ pt.deal.dealNumber }}</strong> from <strong>{{ pt.deal.status }}</strong> to <strong>{{ pt.targetStage }}</strong>.
              @if (pt.isTerminalReopen) {
                Reopening a terminal deal requires manager override and an audit comment.
              } @else {
                Moving backward or skipping intermediate pipeline stages requires a reason for the audit log.
              }
            </p>
            <label class="re-field">
              <span class="re-label">Reason / Audit Comment *</span>
              <textarea
                class="re-control"
                rows="3"
                [(ngModel)]="transitionComment"
                name="transitionComment"
                required
                placeholder="Provide clear context for this stage change..."
              ></textarea>
            </label>
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="closeCommentModal()" [disabled]="transitionSubmitting()">Cancel</button>
              <button type="submit" class="leads__btn leads__btn--solid" [disabled]="transitionSubmitting() || !transitionComment.trim()">
                {{ transitionSubmitting() ? 'Updating...' : 'Confirm Stage Change' }}
              </button>
            </div>
          </form>
        }
      </app-crm-modal>

      <!-- Actionable Stage Gate Blocker Modal -->
      <app-crm-modal
        [open]="gateBlockerOpen()"
        title="Stage Transition Blocked"
        size="md"
        (dismiss)="gateBlockerOpen.set(false)"
      >
        @if (gateBlocker(); as gb) {
          <div class="grid gap-3">
            <p class="text-sm" style="color: var(--text-primary)">
              <strong>{{ gb.dealNumber }}</strong> cannot move to <strong>{{ gb.targetStage }}</strong> until these checklist items are completed:
            </p>
            <ul class="grid gap-2 m-0 p-0 list-none">
              @for (req of gb.missingRequirements; track req) {
                <li class="p-2.5 rounded border text-sm flex items-start gap-2" style="border-color: color-mix(in srgb, #ef4444 35%, var(--card-border)); background: color-mix(in srgb, #ef4444 6%, var(--surface))">
                  <span style="color: #dc2626; font-weight: 700">!</span>
                  <span>{{ req }}</span>
                </li>
              }
            </ul>
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="gateBlockerOpen.set(false)">Close</button>
              <button type="button" class="leads__btn leads__btn--solid" (click)="goToBlockedDealChecklist(gb.dealId)">
                Go to Deal Checklist &rarr;
              </button>
            </div>
          </div>
        }
      </app-crm-modal>
    </div>
  `,
})
export class DealsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  private readonly router = inject(Router);
  protected readonly perms = inject(PermissionService);

  protected readonly stages = DEAL_PIPELINE_STAGES;
  protected readonly lostReasons = DEAL_LOST_REASONS;
  protected readonly viewMode = signal<'board' | 'table'>('board');
  protected readonly deals = signal<DealItem[]>([]);
  protected readonly properties = signal<PropertyItem[]>([]);
  protected readonly leads = signal<LeadItem[]>([]);
  protected readonly contacts = signal<ContactItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly modalOpen = signal(false);

  protected readonly lostModalOpen = signal(false);
  protected readonly commentModalOpen = signal(false);
  protected readonly tokenModalOpen = signal(false);
  protected readonly gateBlockerOpen = signal(false);
  protected readonly transitionSubmitting = signal(false);
  protected readonly pendingTransition = signal<{
    deal: DealItem;
    targetStage: string;
    isTerminalReopen: boolean;
  } | null>(null);
  protected readonly gateBlocker = signal<{
    dealId: number;
    dealNumber: string;
    targetStage: string;
    missingRequirements: string[];
  } | null>(null);

  protected lostReasonChoice: string = DEAL_LOST_REASONS[0];
  protected transitionComment = '';
  protected tokenForm = {
    tokenAmount: 500000,
    tokenPaymentMode: 'RTGS',
    tokenPaidAt: new Date().toISOString().slice(0, 16),
    paymentReference: '',
    comment: '',
  };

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
    status: '',
  };

  protected readonly canReopen = computed(() =>
    this.perms.has('deals.reopen') || this.perms.canViewAllRecords(),
  );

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
    const availableProp = this.properties().find((p) => p.status === 'Available') ?? this.properties()[0];
    this.form = {
      title: '',
      propertyId: availableProp?.id ?? null,
      leadId: this.leads()[0]?.id ?? null,
      buyerContactId: null,
      dealOwnerId: this.users()[0]?.id ?? null,
      agreedPrice: availableProp?.askingPrice ?? 0,
      tokenAmount: 0,
      tokenPaymentMode: 'RTGS',
      commissionPercent: 2.0,
      status: '',
    };
    this.modalOpen.set(true);
  }

  protected onPropertyPick(pid: number | null): void {
    const prop = this.properties().find((p) => p.id === pid);
    if (prop) this.form.agreedPrice = prop.askingPrice;
  }

  protected save(): void {
    if (!this.form.title.trim()) return;
    const payload = {
      ...this.form,
      status: this.form.tokenAmount > 0 ? 'Token Paid' : 'Discussion',
    };
    this.api.createDeal(payload).subscribe({
      next: () => {
        this.toast.success('Booking created & property status synced');
        this.modalOpen.set(false);
        this.load();
      },
      error: (err) => {
        const parsed = parseDealStageError(err);
        this.toast.error(parsed.message || 'Failed to create booking');
      },
    });
  }

  protected optionState(d: DealItem, opt: (typeof DEAL_PIPELINE_STAGES)[number]): { disabled: boolean; title: string } {
    return getStageOptionState(d, opt, this.canReopen());
  }

  protected paidPercent(d: DealItem): number {
    if (!d.agreedPrice || d.agreedPrice <= 0) return 0;
    return Math.min(100, Math.round(((d.totalAmountPaid ?? 0) / d.agreedPrice) * 100));
  }

  protected nextStageHint(d: DealItem): string {
    const next = getNextSequentialStage(d.status);
    if (!next) return '';
    const state = this.optionState(d, next as (typeof DEAL_PIPELINE_STAGES)[number]);
    return state.disabled ? `Next (${next}): Locked` : `Ready for ${next}`;
  }

  protected onStageSelectChange(d: DealItem, event: Event): void {
    const selectEl = event.target as HTMLSelectElement | null;
    const nextStage = selectEl?.value ?? d.status;
    // Revert visual select immediately until backend/modal confirms
    if (selectEl) selectEl.value = d.status;

    const classification = classifyDealTransition(d.status, nextStage, this.canReopen(), d.tokenAmount ?? 0);
    if (classification.isNoOp) return;
    if (!classification.allowed) {
      this.toast.error(classification.disabledReason ?? 'Stage transition not allowed');
      return;
    }

    if (classification.requiresTokenDetails) {
      this.pendingTransition.set({
        deal: d,
        targetStage: nextStage,
        isTerminalReopen: classification.isTerminalReopen,
      });
      this.tokenForm = {
        tokenAmount: d.tokenAmount > 0 ? d.tokenAmount : 500000,
        tokenPaymentMode: d.tokenPaymentMode || 'RTGS',
        tokenPaidAt: this.localDatetimeNow(),
        paymentReference: '',
        comment: '',
      };
      this.tokenModalOpen.set(true);
      return;
    }

    if (classification.requiresLostReason) {
      this.pendingTransition.set({
        deal: d,
        targetStage: nextStage,
        isTerminalReopen: classification.isTerminalReopen,
      });
      this.lostReasonChoice = DEAL_LOST_REASONS[0];
      this.transitionComment = '';
      this.lostModalOpen.set(true);
      return;
    }

    if (classification.requiresComment) {
      this.pendingTransition.set({
        deal: d,
        targetStage: nextStage,
        isTerminalReopen: classification.isTerminalReopen,
      });
      this.transitionComment = '';
      this.commentModalOpen.set(true);
      return;
    }

    this.executeStageChange(d, nextStage);
  }

  protected closeTokenModal(): void {
    this.tokenModalOpen.set(false);
    this.pendingTransition.set(null);
  }

  protected submitTokenModal(): void {
    const pt = this.pendingTransition();
    if (!pt || this.tokenForm.tokenAmount <= 0 || !this.tokenForm.tokenPaidAt) return;
    this.transitionSubmitting.set(true);
    this.api.updateDealStage(pt.deal.id, {
      status: pt.targetStage,
      tokenAmount: this.tokenForm.tokenAmount,
      tokenPaymentMode: this.tokenForm.tokenPaymentMode,
      tokenPaidAt: new Date(this.tokenForm.tokenPaidAt).toISOString(),
      paymentReference: this.tokenForm.paymentReference.trim() || undefined,
      comment: this.tokenForm.comment.trim() || undefined,
    }).subscribe({
      next: () => {
        this.transitionSubmitting.set(false);
        this.tokenModalOpen.set(false);
        this.pendingTransition.set(null);
        this.toast.success(`Booking token recorded & moved to ${pt.targetStage}`);
        this.load();
      },
      error: (err) => {
        this.transitionSubmitting.set(false);
        this.tokenModalOpen.set(false);
        this.pendingTransition.set(null);
        const parsed = parseDealStageError(err);
        if (parsed.code === 'STAGE_GATE_FAILED' && parsed.missingRequirements.length > 0) {
          this.gateBlocker.set({
            dealId: pt.deal.id,
            dealNumber: pt.deal.dealNumber,
            targetStage: parsed.targetStage || pt.targetStage,
            missingRequirements: parsed.missingRequirements,
          });
          this.gateBlockerOpen.set(true);
        } else {
          this.toast.error(parsed.message);
        }
        this.load();
      },
    });
  }

  private localDatetimeNow(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  protected closeLostModal(): void {
    this.lostModalOpen.set(false);
    this.pendingTransition.set(null);
    this.transitionComment = '';
  }

  protected submitLostModal(): void {
    const pt = this.pendingTransition();
    if (!pt) return;
    const comment = this.transitionComment.trim();
    if (pt.isTerminalReopen && !comment) {
      this.toast.error('Audit comment is required when changing a terminal deal.');
      return;
    }
    this.executeStageChange(pt.deal, pt.targetStage, this.lostReasonChoice, comment || undefined);
  }

  protected closeCommentModal(): void {
    this.commentModalOpen.set(false);
    this.pendingTransition.set(null);
    this.transitionComment = '';
  }

  protected submitCommentModal(): void {
    const pt = this.pendingTransition();
    const comment = this.transitionComment.trim();
    if (!pt || !comment) {
      this.toast.error('Please enter a reason/comment for this stage change.');
      return;
    }
    this.executeStageChange(pt.deal, pt.targetStage, undefined, comment);
  }

  protected goToBlockedDealChecklist(dealId: number): void {
    this.gateBlockerOpen.set(false);
    void this.router.navigate(['/deals', dealId]);
  }

  private executeStageChange(d: DealItem, nextStage: string, lostReason?: string, comment?: string): void {
    this.transitionSubmitting.set(true);
    this.api.updateDealStage(d.id, nextStage, lostReason, comment).subscribe({
      next: () => {
        this.transitionSubmitting.set(false);
        this.lostModalOpen.set(false);
        this.commentModalOpen.set(false);
        this.pendingTransition.set(null);
        this.transitionComment = '';
        this.toast.success(`Booking moved to ${nextStage}`);
        this.load();
      },
      error: (err) => {
        this.transitionSubmitting.set(false);
        this.lostModalOpen.set(false);
        this.commentModalOpen.set(false);
        this.pendingTransition.set(null);
        const parsed = parseDealStageError(err);
        if (parsed.code === 'STAGE_GATE_FAILED' && parsed.missingRequirements.length > 0) {
          this.gateBlocker.set({
            dealId: d.id,
            dealNumber: d.dealNumber,
            targetStage: parsed.targetStage || nextStage,
            missingRequirements: parsed.missingRequirements,
          });
          this.gateBlockerOpen.set(true);
        } else {
          this.toast.error(parsed.message);
        }
        this.load();
      },
    });
  }

  protected formatInr(v: number): string {
    return formatIndianCurrency(v);
  }
}
