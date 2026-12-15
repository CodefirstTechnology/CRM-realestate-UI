import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import type { ActivityApiRecord, ActivityGroup } from '../../core/services/activities/activity-api.models';
import { PermissionService } from '../../core/services/permission.service';
import { RealEstateApiService } from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { EntityActivityTimelineComponent } from '../../shared/components/entity-activity-timeline/entity-activity-timeline.component';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';
import {
  classifyDealTransition,
  DEAL_LOST_REASONS,
  type DealReadinessInput,
  evaluateDealStageGates,
  getNextSequentialStage,
  getStageOptionState,
  parseDealStageError,
} from './deal-stage-validation.util';
import { DEAL_PIPELINE_STAGES } from './token-receipt-pdf.config';
import { type TokenReceiptDealPayload, TokenReceiptPdfService } from './token-receipt-pdf.service';

interface DealMilestoneRow {
  id: number;
  milestoneTitle: string;
  dueDate?: string;
  amountDue: number;
  amountPaid: number;
  paymentReference: string;
  status: string;
}

interface DealDocumentRow {
  id: number;
  documentType: string;
  title: string;
  isVerified: boolean;
  fileUrl: string;
}

interface DealStageHistoryRow {
  id: number;
  dealId: number;
  previousStage: string;
  newStage: string;
  changedByUserId?: number | null;
  changedByUserName?: string;
  changedAt: string;
  comment: string;
}

@Component({
  selector: 'app-deal-detail',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, CrmModalComponent, EntityActivityTimelineComponent],
  template: `
    <div class="re-page">
      <div class="mb-4">
        <a routerLink="/deals" class="leads__name-link text-sm">&larr; Back to Deals &amp; Bookings</a>
      </div>

      @if (loading()) {
        <div class="card p-6 text-sm" style="color: var(--text-muted)">Loading deal details...</div>
      } @else if (loadError()) {
        <div class="card p-6 text-sm">
          <p class="font-semibold mb-2">Unable to load deal</p>
          <p style="color: var(--text-muted)">{{ loadError() }}</p>
        </div>
      } @else if (deal(); as d) {
        <header class="re-head">
          <div>
            <p class="re-eyebrow">
              {{ d['dealNumber'] }} · {{ d['status'] }}
              @if (d['sourceVisitCode']) { · From Visit {{ d['sourceVisitCode'] }} }
            </p>
            <h1 class="re-title">{{ d['title'] }}</h1>
            <p class="re-sub">Buyer: {{ d['buyerName'] }} ({{ d['buyerMobile'] }}) · Advisor: {{ d['dealOwnerName'] }}</p>
          </div>
          <div class="re-actions">
            <select
              class="leads__filter-select"
              [value]="currentStatus()"
              (change)="onStageSelectChange($event)"
              aria-label="Change booking stage"
            >
              @for (opt of stages; track opt) {
                @let optState = optionState(opt);
                <option
                  [value]="opt"
                  [selected]="opt === currentStatus()"
                  [disabled]="optState.disabled"
                  [title]="optState.title"
                >
                  {{ opt }}{{ optState.disabled ? ' (Locked)' : '' }}
                </option>
              }
            </select>
            <button type="button" class="leads__btn leads__btn--solid" (click)="downloadTokenPdf()">
              Download Token Receipt PDF
            </button>
          </div>
        </header>

        @if (d['lostReason'] && currentStatus() === 'Lost') {
          <div
            class="card p-3 mb-4 text-sm flex flex-wrap items-center justify-between gap-2"
            style="border-color: color-mix(in srgb, #ef4444 40%, var(--card-border)); background: color-mix(in srgb, #ef4444 7%, var(--surface))"
          >
            <div>
              <strong style="color: #b91c1c">Marked Lost:</strong>
              <span class="ml-1">{{ d['lostReason'] }}</span>
            </div>
            @if (canReopen()) {
              <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.3rem 0.7rem" (click)="startStageChange('Hold')">
                Reopen to Hold
              </button>
            }
          </div>
        }

        <!-- Next Stage Readiness Banner -->
        @if (nextStage(); as ns) {
          <section class="card p-4 mb-4" aria-label="Next stage readiness">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-bold uppercase tracking-wider" style="color: var(--text-muted)">Next Stage Readiness</span>
                  <span class="leads__tag" [class]="nextStageMissing().length === 0 ? 'leads__tag--ok' : 'leads__tag--warn'">
                    {{ nextStageMissing().length === 0 ? 'Ready for ' + ns : nextStageMissing().length + ' Gate(s) Remaining' }}
                  </span>
                </div>
                <p class="text-sm mt-1" style="color: var(--text-muted)">
                  @if (nextStageMissing().length === 0) {
                    All compliance and payment requirements for <strong>{{ ns }}</strong> are complete.
                  } @else {
                    Complete the checklist items below to unlock <strong>{{ ns }}</strong>:
                  }
                </p>
              </div>
              <button
                type="button"
                class="leads__btn leads__btn--solid shrink-0"
                [disabled]="nextStageMissing().length > 0 || transitionSubmitting()"
                (click)="startStageChange(ns)"
              >
                Advance to {{ ns }} &rarr;
              </button>
            </div>

            @if (nextStageMissing().length > 0) {
              <ul class="mt-3 pt-3 border-t grid grid-cols-1 sm:grid-cols-2 gap-2 m-0 p-0 list-none" style="border-color: var(--card-border)">
                @for (item of nextStageMissing(); track item) {
                  <li class="text-xs px-2.5 py-1.5 rounded border flex items-center gap-2" style="border-color: color-mix(in srgb, #f59e0b 40%, var(--card-border)); background: color-mix(in srgb, #f59e0b 8%, var(--surface))">
                    <span style="color: #b45309; font-weight: 700">•</span>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        } @else if (currentStatus() === 'Closed Won') {
          <section
            class="card p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style="border-color: color-mix(in srgb, #22c55e 40%, var(--card-border)); background: color-mix(in srgb, #22c55e 6%, var(--surface))"
          >
            <div>
              <span class="leads__tag leads__tag--ok">Deal Closed Won</span>
              <p class="text-sm mt-1" style="color: var(--text-muted)">
                All compliance documents verified and 100% of agreed milestones collected.
              </p>
            </div>
            @if (canReopen()) {
              <button type="button" class="leads__btn leads__btn--ghost shrink-0" (click)="startStageChange('Hold')">
                Reopen Booking (Admin)
              </button>
            }
          </section>
        }

        <section class="sales-dash__kpi-strip">
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Agreed Price</span>
            <span class="sales-dash__kpi-value">{{ formatInr(d['agreedPrice']) }}</span>
          </div>
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Milestones Paid</span>
            <span class="sales-dash__kpi-value">{{ formatInr(totalMilestonesPaid()) }}</span>
            <span class="sales-dash__kpi-sub">Token: {{ formatInr(d['tokenAmount']) }} ({{ d['tokenPaymentMode'] || '—' }})</span>
          </div>
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Agency Commission ({{ d['commissionPercent'] }}%)</span>
            <span class="sales-dash__kpi-value">{{ formatInr(d['commissionAmount']) }}</span>
            <span class="sales-dash__kpi-sub">Status: {{ d['commissionStatus'] }}</span>
          </div>
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Property Status</span>
            <span class="sales-dash__kpi-value">{{ property()?.['status'] || '—' }}</span>
            <span class="sales-dash__kpi-sub">{{ property()?.['propertyCode'] }} · {{ property()?.['locality'] }}</span>
          </div>
        </section>

        <div class="re-tabs mb-4">
          <button type="button" class="re-tab" [class.is-active]="activeTab() === 'checklist'" (click)="activeTab.set('checklist')">
            Checklist &amp; Milestones ({{ verifiedDocsCount() }}/{{ documents().length }} Docs)
          </button>
          <button type="button" class="re-tab" [class.is-active]="activeTab() === 'audit'" (click)="activeTab.set('audit')">
            Stage History &amp; Audit Trail ({{ stageHistories().length }})
          </button>
        </div>

        @if (activeTab() === 'checklist') {
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Payment Milestones</h2>
              <div class="grid gap-2 mb-4">
                @for (m of milestones(); track m.id) {
                  <div class="p-3 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-2" style="border-color: var(--card-border)">
                    <div>
                      <div class="font-semibold text-sm">{{ m.milestoneTitle }}</div>
                      <div class="text-xs" style="color: var(--text-muted)">
                        Due: {{ formatInr(m.amountDue) }} · Paid: {{ formatInr(m.amountPaid) }}
                        @if (m.paymentReference) { · Ref: {{ m.paymentReference }} }
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        class="leads__tag"
                        [class]="m.status === 'Paid' ? 'leads__tag--ok' : m.status === 'Overdue' ? 'leads__tag--bad' : 'leads__tag--warn'"
                      >
                        {{ m.status }}
                      </span>
                      @if (m.status !== 'Paid') {
                        <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem" (click)="openMarkPaidModal(m)">
                          Mark Paid
                        </button>
                      }
                    </div>
                  </div>
                } @empty {
                  <p class="text-xs" style="color: var(--text-muted)">No payment milestones recorded yet.</p>
                }
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t" style="border-color: var(--card-border)">
                <input class="re-control" [(ngModel)]="newMilestoneTitle" placeholder="Milestone title" />
                <input type="number" class="re-control" [(ngModel)]="newMilestoneAmount" placeholder="Amount ₹" />
                <button type="button" class="leads__btn leads__btn--solid" (click)="addMilestone()">+ Add Milestone</button>
              </div>
            </section>

            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Document Verification Checklist</h2>
              <div class="grid gap-2 mb-4">
                @for (doc of documents(); track doc.id) {
                  <div class="p-3 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-2" style="border-color: var(--card-border)">
                    <div>
                      <div class="font-semibold text-sm">{{ doc.documentType }}</div>
                      <div class="text-xs" style="color: var(--text-muted)">{{ doc.title }}</div>
                    </div>
                    <button
                      type="button"
                      class="leads__btn"
                      [class]="doc.isVerified ? 'leads__btn--ghost' : 'leads__btn--solid'"
                      style="padding: 0.25rem 0.6rem"
                      (click)="toggleVerify(doc)"
                    >
                      {{ doc.isVerified ? 'Verified ✓' : 'Mark Verified' }}
                    </button>
                  </div>
                }
              </div>
            </section>
          </div>
        } @else {
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Stage Transition History</h2>
              <div class="grid gap-2.5">
                @for (h of stageHistories(); track h.id) {
                  <div class="p-3 rounded border text-sm" style="border-color: var(--card-border)">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="leads__tag leads__tag--muted">{{ h.previousStage || 'New' }}</span>
                        <span>&rarr;</span>
                        <span class="leads__tag leads__tag--accent">{{ h.newStage }}</span>
                      </div>
                      <span class="text-xs" style="color: var(--text-muted)">{{ h.changedAt | date:'medium' }}</span>
                    </div>
                    <div class="text-xs mt-1.5" style="color: var(--text-muted)">
                      Changed by: <strong>{{ h.changedByUserName || 'System' }}</strong>
                    </div>
                    @if (h.newStage === 'Lost' && d['lostReason']) {
                      <div class="text-xs mt-1" style="color: #b91c1c">
                        Lost Reason: <strong>{{ d['lostReason'] }}</strong>
                      </div>
                    }
                    @if (h.comment) {
                      <div class="text-xs mt-1.5 p-2 rounded" style="background: var(--body-bg); color: var(--text-primary)">
                        {{ h.comment }}
                      </div>
                    }
                  </div>
                } @empty {
                  <p class="text-xs" style="color: var(--text-muted)">No stage transitions recorded yet.</p>
                }
              </div>
            </section>

            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Booking Activity Timeline</h2>
              <div class="flex flex-col sm:flex-row gap-2 mb-3">
                <input class="re-control" [(ngModel)]="commentText" placeholder="Add a booking audit note..." />
                <button type="button" class="leads__btn leads__btn--solid shrink-0" (click)="postComment()">Log Note</button>
              </div>
              <app-entity-activity-timeline [groups]="activityGroups()" />
            </section>
          </div>
        }
      }

      <!-- Record Booking Token Modal (Discussion -> Token Paid) -->
      <app-crm-modal [open]="tokenModalOpen()" title="Record Booking Token" size="md" (dismiss)="tokenModalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="submitTokenModal()">
          <p class="re-field re-field--full text-sm m-0" style="color: var(--text-muted)">
            Moving to <strong>Token Paid</strong> locks the property as <strong>Hold</strong> and verifies the Token Receipt document.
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
            <button type="button" class="leads__btn leads__btn--ghost" (click)="tokenModalOpen.set(false)" [disabled]="transitionSubmitting()">Cancel</button>
            <button
              type="submit"
              class="leads__btn leads__btn--solid"
              [disabled]="transitionSubmitting() || tokenForm.tokenAmount <= 0 || !tokenForm.tokenPaidAt"
            >
              {{ transitionSubmitting() ? 'Recording...' : 'Confirm Token & Move Stage' }}
            </button>
          </div>
        </form>
      </app-crm-modal>

      <!-- Mark Milestone Paid Modal -->
      <app-crm-modal [open]="paidModalOpen()" title="Mark Milestone Paid" size="sm" (dismiss)="paidModalOpen.set(false)">
        @if (payingMilestone(); as pm) {
          <form class="grid gap-3" (ngSubmit)="submitMarkMilestonePaid()">
            <p class="text-sm" style="color: var(--text-muted)">
              Record full payment of <strong>{{ formatInr(pm.amountDue) }}</strong> for <strong>{{ pm.milestoneTitle }}</strong>.
            </p>
            <label class="re-field">
              <span class="re-label">Payment Reference (UTR / Cheque No) *</span>
              <input class="re-control" [(ngModel)]="paymentRefInput" name="paymentRefInput" required placeholder="RTGS-123456" />
            </label>
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="paidModalOpen.set(false)">Cancel</button>
              <button type="submit" class="leads__btn leads__btn--solid">Confirm Paid</button>
            </div>
          </form>
        }
      </app-crm-modal>

      <!-- Lost Deal Reason Modal -->
      <app-crm-modal [open]="lostModalOpen()" title="Mark Booking as Lost" size="sm" (dismiss)="lostModalOpen.set(false)">
        <form class="grid gap-3" (ngSubmit)="submitLostModal()">
          <p class="text-sm" style="color: var(--text-muted)">
            Select a structured reason for marking this booking Lost and add optional audit notes.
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
            <textarea class="re-control" rows="3" [(ngModel)]="transitionComment" name="lostComment" placeholder="Additional context..."></textarea>
          </label>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="lostModalOpen.set(false)" [disabled]="transitionSubmitting()">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--danger" [disabled]="transitionSubmitting()">
              {{ transitionSubmitting() ? 'Updating...' : 'Confirm Mark Lost' }}
            </button>
          </div>
        </form>
      </app-crm-modal>

      <!-- Stage Change / Reopen Comment Modal -->
      <app-crm-modal
        [open]="commentModalOpen()"
        [title]="pendingIsReopen() ? 'Reopen Terminal Booking' : 'Stage Transition Reason Required'"
        size="sm"
        (dismiss)="commentModalOpen.set(false)"
      >
        <form class="grid gap-3" (ngSubmit)="submitCommentModal()">
          <p class="text-sm" style="color: var(--text-muted)">
            Moving from <strong>{{ currentStatus() }}</strong> to <strong>{{ pendingTargetStage() }}</strong> requires an audit comment.
          </p>
          <label class="re-field">
            <span class="re-label">Reason / Audit Comment *</span>
            <textarea class="re-control" rows="3" [(ngModel)]="transitionComment" name="transitionComment" required placeholder="Explain why this stage change is needed..."></textarea>
          </label>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="commentModalOpen.set(false)" [disabled]="transitionSubmitting()">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid" [disabled]="transitionSubmitting() || !transitionComment.trim()">
              {{ transitionSubmitting() ? 'Updating...' : 'Confirm Stage Change' }}
            </button>
          </div>
        </form>
      </app-crm-modal>

      <!-- Stage Gate Blocker Modal -->
      <app-crm-modal [open]="gateBlockerOpen()" title="Stage Transition Blocked" size="md" (dismiss)="gateBlockerOpen.set(false)">
        <div class="grid gap-3">
          <p class="text-sm">
            Cannot move to <strong>{{ gateBlockerTarget() }}</strong> until the following requirements are completed:
          </p>
          <ul class="grid gap-2 m-0 p-0 list-none">
            @for (req of gateBlockerItems(); track req) {
              <li class="p-2.5 rounded border text-sm flex items-start gap-2" style="border-color: color-mix(in srgb, #ef4444 35%, var(--card-border)); background: color-mix(in srgb, #ef4444 6%, var(--surface))">
                <span style="color: #dc2626; font-weight: 700">!</span>
                <span>{{ req }}</span>
              </li>
            }
          </ul>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--solid" (click)="gateBlockerOpen.set(false); activeTab.set('checklist')">
              Go to Checklist
            </button>
          </div>
        </div>
      </app-crm-modal>
    </div>
  `,
})
export class DealDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly pdfService = inject(TokenReceiptPdfService);
  protected readonly perms = inject(PermissionService);

  protected readonly stages = DEAL_PIPELINE_STAGES;
  protected readonly lostReasons = DEAL_LOST_REASONS;

  protected readonly deal = signal<Record<string, unknown> | null>(null);
  protected readonly property = signal<Record<string, unknown> | null>(null);
  protected readonly milestones = signal<DealMilestoneRow[]>([]);
  protected readonly documents = signal<DealDocumentRow[]>([]);
  protected readonly stageHistories = signal<DealStageHistoryRow[]>([]);
  protected readonly rawActivities = signal<ActivityApiRecord[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly activeTab = signal<'checklist' | 'audit'>('checklist');

  protected readonly paidModalOpen = signal(false);
  protected readonly payingMilestone = signal<DealMilestoneRow | null>(null);
  protected paymentRefInput = '';

  protected readonly lostModalOpen = signal(false);
  protected readonly commentModalOpen = signal(false);
  protected readonly tokenModalOpen = signal(false);
  protected readonly gateBlockerOpen = signal(false);
  protected readonly gateBlockerTarget = signal('');
  protected readonly gateBlockerItems = signal<string[]>([]);
  protected readonly pendingTargetStage = signal('');
  protected readonly pendingIsReopen = signal(false);
  protected readonly transitionSubmitting = signal(false);

  protected lostReasonChoice: string = DEAL_LOST_REASONS[0];
  protected transitionComment = '';
  protected tokenForm = {
    tokenAmount: 500000,
    tokenPaymentMode: 'RTGS',
    tokenPaidAt: new Date().toISOString().slice(0, 16),
    paymentReference: '',
    comment: '',
  };
  protected commentText = '';

  protected newMilestoneTitle = '';
  protected newMilestoneAmount = 0;
  private dealId = 0;

  protected readonly canReopen = computed(() =>
    this.perms.has('deals.reopen') || this.perms.canViewAllRecords(),
  );

  protected readonly currentStatus = computed(() => String(this.deal()?.['status'] ?? 'Token Paid'));

  protected readonly verifiedDocsCount = computed(() =>
    this.documents().filter((doc) => doc.isVerified).length,
  );

  protected readonly totalMilestonesPaid = computed(() =>
    this.milestones().reduce((sum, m) => sum + Number(m.amountPaid ?? 0), 0),
  );

  protected readonly readinessInput = computed<DealReadinessInput>(() => {
    const d = this.deal();
    const p = this.property();
    const ms = this.milestones();
    return {
      status: String(d?.['status'] ?? 'Discussion'),
      agreedPrice: Number(d?.['agreedPrice'] ?? 0),
      tokenAmount: Number(d?.['tokenAmount'] ?? 0),
      propertyId: (d?.['propertyId'] as number | null) ?? null,
      propertyStatus: p?.['status'] ? String(p['status']) : null,
      transactionType: p?.['transactionType'] ? String(p['transactionType']) : null,
      buyerContactId: (d?.['buyerContactId'] as number | null) ?? null,
      leadId: (d?.['leadId'] as number | null) ?? null,
      verifiedDocTypes: this.documents().filter((x) => x.isVerified).map((x) => x.documentType),
      totalAmountPaid: this.totalMilestonesPaid(),
      hasOverdueMilestones: ms.some((m) => m.status === 'Overdue'),
      hasPendingMilestones: ms.some((m) => m.status === 'Pending' || m.status === 'Overdue'),
      overdueMilestoneTitles: ms.filter((m) => m.status === 'Overdue').map((m) => m.milestoneTitle),
      pendingMilestoneTitles: ms.filter((m) => m.status === 'Pending' || m.status === 'Overdue').map((m) => m.milestoneTitle),
      visitedStages: (d?.['visitedStages'] as string[] | undefined) ?? [],
    };
  });

  protected readonly nextStage = computed(() => getNextSequentialStage(this.currentStatus()));

  protected readonly nextStageMissing = computed(() => {
    const ns = this.nextStage();
    if (!ns) return [];
    return evaluateDealStageGates(this.readinessInput(), ns, { checkTokenFields: false });
  });

  protected readonly activityGroups = computed<ActivityGroup[]>(() =>
    this.rawActivities().map((a) => ({
      id: String(a.id),
      actorName: a.actorName || 'System',
      actorUserId: a.actorUserId,
      createdAt: a.createdAt,
      whenLabel: new Date(a.createdAt).toLocaleString('en-IN'),
      iconKind: a.actionType.includes('comment') ? 'comment' : a.actionType.includes('status') || a.actionType.includes('reopen') ? 'bolt' : 'edit',
      items: [{ ...a, whenLabel: new Date(a.createdAt).toLocaleString('en-IN') }],
    })),
  );

  ngOnInit(): void {
    this.dealId = Number(this.route.snapshot.paramMap.get('id'));
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.getDeal(this.dealId).subscribe({
      next: (res) => {
        this.deal.set(res);
        this.property.set((res['property'] as Record<string, unknown> | null) ?? null);
        this.milestones.set((res['paymentMilestones'] as DealMilestoneRow[]) ?? []);
        this.documents.set((res['documents'] as DealDocumentRow[]) ?? []);
        this.stageHistories.set((res['stageHistories'] as DealStageHistoryRow[]) ?? []);
        this.rawActivities.set((res['activities'] as ActivityApiRecord[]) ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.title || err?.error?.message || err?.error || err?.message || 'Failed to load booking details.';
        this.loadError.set(typeof msg === 'string' ? msg : 'Failed to load booking details.');
      },
    });
  }

  protected optionState(opt: (typeof DEAL_PIPELINE_STAGES)[number]): { disabled: boolean; title: string } {
    return getStageOptionState(this.readinessInput(), opt, this.canReopen());
  }

  protected onStageSelectChange(event: Event): void {
    const selectEl = event.target as HTMLSelectElement | null;
    const nextStage = selectEl?.value ?? this.currentStatus();
    if (selectEl) selectEl.value = this.currentStatus();
    this.startStageChange(nextStage);
  }

  protected startStageChange(nextStage: string): void {
    const tokenAmt = Number(this.deal()?.['tokenAmount'] ?? 0);
    const classification = classifyDealTransition(this.currentStatus(), nextStage, this.canReopen(), tokenAmt);
    if (classification.isNoOp) return;
    if (!classification.allowed) {
      this.toast.error(classification.disabledReason ?? 'Stage transition not allowed');
      return;
    }

    if (classification.requiresTokenDetails) {
      const d = this.deal();
      const pad = (n: number) => String(n).padStart(2, '0');
      const now = new Date();
      this.pendingTargetStage.set(nextStage);
      this.tokenForm = {
        tokenAmount: tokenAmt > 0 ? tokenAmt : 500000,
        tokenPaymentMode: String(d?.['tokenPaymentMode'] || 'RTGS'),
        tokenPaidAt: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`,
        paymentReference: '',
        comment: '',
      };
      this.tokenModalOpen.set(true);
      return;
    }

    if (classification.requiresLostReason) {
      this.pendingTargetStage.set(nextStage);
      this.pendingIsReopen.set(classification.isTerminalReopen);
      this.lostReasonChoice = DEAL_LOST_REASONS[0];
      this.transitionComment = '';
      this.lostModalOpen.set(true);
      return;
    }

    if (classification.requiresComment) {
      this.pendingTargetStage.set(nextStage);
      this.pendingIsReopen.set(classification.isTerminalReopen);
      this.transitionComment = '';
      this.commentModalOpen.set(true);
      return;
    }

    this.executeStageChange(nextStage);
  }

  protected submitTokenModal(): void {
    if (this.tokenForm.tokenAmount <= 0 || !this.tokenForm.tokenPaidAt) return;
    const nextStage = this.pendingTargetStage() || 'Token Paid';
    this.transitionSubmitting.set(true);
    this.api.updateDealStage(this.dealId, {
      status: nextStage,
      tokenAmount: this.tokenForm.tokenAmount,
      tokenPaymentMode: this.tokenForm.tokenPaymentMode,
      tokenPaidAt: new Date(this.tokenForm.tokenPaidAt).toISOString(),
      paymentReference: this.tokenForm.paymentReference.trim() || undefined,
      comment: this.tokenForm.comment.trim() || undefined,
    }).subscribe({
      next: () => {
        this.transitionSubmitting.set(false);
        this.tokenModalOpen.set(false);
        this.toast.success(`Booking token recorded & moved to ${nextStage}`);
        this.load();
      },
      error: (err) => {
        this.transitionSubmitting.set(false);
        this.tokenModalOpen.set(false);
        const parsed = parseDealStageError(err);
        if (parsed.code === 'STAGE_GATE_FAILED' && parsed.missingRequirements.length > 0) {
          this.gateBlockerTarget.set(parsed.targetStage || nextStage);
          this.gateBlockerItems.set(parsed.missingRequirements);
          this.gateBlockerOpen.set(true);
        } else {
          this.toast.error(parsed.message);
        }
      },
    });
  }

  protected submitLostModal(): void {
    const comment = this.transitionComment.trim();
    if (this.pendingIsReopen() && !comment) {
      this.toast.error('Audit comment is required when changing a terminal deal.');
      return;
    }
    this.executeStageChange('Lost', this.lostReasonChoice, comment || undefined);
  }

  protected submitCommentModal(): void {
    const comment = this.transitionComment.trim();
    if (!comment) {
      this.toast.error('Please enter an audit comment.');
      return;
    }
    this.executeStageChange(this.pendingTargetStage(), undefined, comment);
  }

  private executeStageChange(nextStage: string, lostReason?: string, comment?: string): void {
    this.transitionSubmitting.set(true);
    this.api.updateDealStage(this.dealId, nextStage, lostReason, comment).subscribe({
      next: () => {
        this.transitionSubmitting.set(false);
        this.lostModalOpen.set(false);
        this.commentModalOpen.set(false);
        this.transitionComment = '';
        this.toast.success(`Booking moved to ${nextStage}`);
        this.load();
      },
      error: (err) => {
        this.transitionSubmitting.set(false);
        this.lostModalOpen.set(false);
        this.commentModalOpen.set(false);
        const parsed = parseDealStageError(err);
        if (parsed.code === 'STAGE_GATE_FAILED' && parsed.missingRequirements.length > 0) {
          this.gateBlockerTarget.set(parsed.targetStage || nextStage);
          this.gateBlockerItems.set(parsed.missingRequirements);
          this.gateBlockerOpen.set(true);
        } else {
          this.toast.error(parsed.message);
        }
      },
    });
  }

  protected addMilestone(): void {
    if (!this.newMilestoneTitle.trim() || this.newMilestoneAmount <= 0) return;
    this.api.addMilestone(this.dealId, {
      milestoneTitle: this.newMilestoneTitle.trim(),
      amountDue: this.newMilestoneAmount,
      amountPaid: 0,
      status: 'Pending',
    }).subscribe({
      next: () => {
        this.newMilestoneTitle = '';
        this.newMilestoneAmount = 0;
        this.toast.success('Milestone added');
        this.load();
      },
    });
  }

  protected openMarkPaidModal(m: DealMilestoneRow): void {
    this.payingMilestone.set(m);
    this.paymentRefInput = 'RTGS-' + Date.now().toString().slice(-6);
    this.paidModalOpen.set(true);
  }

  protected submitMarkMilestonePaid(): void {
    const m = this.payingMilestone();
    if (!m || !this.paymentRefInput.trim()) return;
    this.api.updateMilestone(this.dealId, m.id, {
      milestoneTitle: m.milestoneTitle,
      amountDue: m.amountDue,
      amountPaid: m.amountDue,
      paymentReference: this.paymentRefInput.trim(),
      status: 'Paid',
    }).subscribe({
      next: () => {
        this.paidModalOpen.set(false);
        this.payingMilestone.set(null);
        this.toast.success('Milestone marked paid');
        this.load();
      },
    });
  }

  protected toggleVerify(doc: DealDocumentRow): void {
    this.api.verifyDealDocument(this.dealId, doc.id, !doc.isVerified, doc.fileUrl).subscribe({
      next: () => {
        this.toast.success(!doc.isVerified ? 'Document verified' : 'Verification removed');
        this.load();
      },
    });
  }

  protected postComment(): void {
    if (!this.commentText.trim()) return;
    this.api.addComment('deal', this.dealId, this.commentText.trim()).subscribe({
      next: () => {
        this.commentText = '';
        this.toast.success('Audit note logged');
        this.load();
      },
    });
  }

  protected downloadTokenPdf(): void {
    const d = this.deal();
    if (!d) return;
    void this.pdfService.download(d as unknown as TokenReceiptDealPayload);
  }

  protected formatInr(v: unknown): string {
    return formatIndianCurrency(Number(v ?? 0));
  }
}
