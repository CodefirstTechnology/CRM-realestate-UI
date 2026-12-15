import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { RealEstateApiService } from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';
import { type TokenReceiptDealPayload, TokenReceiptPdfService } from './token-receipt-pdf.service';

@Component({
  selector: 'app-deal-detail',
  standalone: true,
  imports: [RouterLink, FormsModule],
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
            <p class="re-eyebrow">{{ d['dealNumber'] }} · {{ d['status'] }}</p>
            <h1 class="re-title">{{ d['title'] }}</h1>
            <p class="re-sub">Buyer: {{ d['buyerName'] }} ({{ d['buyerMobile'] }}) · Advisor: {{ d['dealOwnerName'] }}</p>
          </div>
          <div class="re-actions">
            <button type="button" class="leads__btn leads__btn--solid" (click)="downloadTokenPdf()">
              Download Token Receipt PDF
            </button>
          </div>
        </header>

        <section class="sales-dash__kpi-strip">
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Agreed Price</span>
            <span class="sales-dash__kpi-value">{{ formatInr(d['agreedPrice']) }}</span>
          </div>
          <div class="sales-dash__kpi">
            <span class="sales-dash__kpi-label">Token Paid</span>
            <span class="sales-dash__kpi-value">{{ formatInr(d['tokenAmount']) }}</span>
            <span class="sales-dash__kpi-sub">Mode: {{ d['tokenPaymentMode'] || '—' }}</span>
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
                    <span class="leads__tag" [class]="m.status === 'Paid' ? 'leads__tag--ok' : 'leads__tag--warn'">{{ m.status }}</span>
                    @if (m.status !== 'Paid') {
                      <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem" (click)="markMilestonePaid(m)">Mark Paid</button>
                    }
                  </div>
                </div>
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
      }
    </div>
  `,
})
export class DealDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly pdfService = inject(TokenReceiptPdfService);

  protected readonly deal = signal<Record<string, unknown> | null>(null);
  protected readonly property = signal<Record<string, unknown> | null>(null);
  protected readonly milestones = signal<{ id: number; milestoneTitle: string; dueDate?: string; amountDue: number; amountPaid: number; paymentReference: string; status: string }[]>([]);
  protected readonly documents = signal<{ id: number; documentType: string; title: string; isVerified: boolean; fileUrl: string }[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected newMilestoneTitle = '';
  protected newMilestoneAmount = 0;
  private dealId = 0;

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
        this.milestones.set((res['paymentMilestones'] as never[]) ?? []);
        this.documents.set((res['documents'] as never[]) ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.title || err?.error || err?.message || 'Failed to load booking details.';
        this.loadError.set(typeof msg === 'string' ? msg : 'Failed to load booking details.');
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

  protected markMilestonePaid(m: { id: number; milestoneTitle: string; amountDue: number }): void {
    const ref = prompt('Payment Reference (UTR / Cheque No):', 'RTGS-' + Date.now().toString().slice(-6)) ?? '';
    this.api.updateMilestone(this.dealId, m.id, {
      milestoneTitle: m.milestoneTitle,
      amountDue: m.amountDue,
      amountPaid: m.amountDue,
      paymentReference: ref,
      status: 'Paid',
    }).subscribe({
      next: () => {
        this.toast.success('Milestone marked paid');
        this.load();
      },
    });
  }

  protected toggleVerify(doc: { id: number; isVerified: boolean; fileUrl: string }): void {
    this.api.verifyDealDocument(this.dealId, doc.id, !doc.isVerified, doc.fileUrl).subscribe({
      next: () => {
        this.toast.success(!doc.isVerified ? 'Document verified' : 'Verification removed');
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
