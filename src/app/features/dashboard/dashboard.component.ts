import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import {
  type DashboardDateVisitItem,
  type DashboardVisitsByDateResponse,
  RealEstateApiService,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';

interface DashboardSummary {
  kpis: {
    availableProperties: number;
    activeBuyerLeads: number;
    siteVisitsThisWeek: number;
    todaysSiteVisitsCount?: number;
    bookedDealsCount: number;
    bookedDealValue: number;
    totalCommission: number;
  };
  leadSourceBreakdown: { source: string; count: number }[];
  todaysVisits: {
    id: number;
    visitCode: string;
    scheduledAt: string;
    visitStatus: string;
    pickupRequired: boolean;
    leadId: number;
    leadName: string;
    leadMobile: string;
    propertyId: number;
    propertyTitle: string;
    locality: string;
    agentName: string;
  }[];
  overdueFollowUps: {
    id: number;
    title: string;
    taskType: string;
    priority: string;
    dueAt: string;
    relatedLeadId?: number;
    leadName?: string;
    assigneeName: string;
  }[];
  agentPerformance: {
    userId: number;
    fullName: string;
    role: string;
    leadsCount: number;
    visitsCompleted: number;
    dealsCount: number;
    dealValue: number;
    commission: number;
  }[];
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, FormsModule, CrmModalComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);

  protected readonly todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  protected readonly loading = signal(true);
  protected readonly data = signal<DashboardSummary | null>(null);

  protected readonly selectedVisitDate = signal<string>(this.todayIso);
  protected readonly visitsByDateData = signal<DashboardVisitsByDateResponse | null>(null);
  protected readonly visitsDateLoading = signal(false);
  protected readonly visitsDateError = signal<string | null>(null);
  protected readonly visitsModalOpen = signal(false);
  protected readonly completingVisitId = signal<number | null>(null);

  protected readonly selectedDateVisits = computed<DashboardDateVisitItem[]>(
    () => this.visitsByDateData()?.visits ?? [],
  );

  protected readonly selectedDateBadge = computed(() =>
    this.selectedVisitDate() === this.todayIso ? 'Today' : this.formatShortDate(this.selectedVisitDate()),
  );

  protected readonly visitsModalTitle = computed(
    () => `Site Visits — ${this.selectedDateBadge()} (${this.selectedDateVisits().length})`,
  );

  protected readonly totalSourceCount = computed(() =>
    (this.data()?.leadSourceBreakdown ?? []).reduce((acc, s) => acc + s.count, 0),
  );

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getDashboardSummary().subscribe({
      next: (res) => {
        this.data.set(res as unknown as DashboardSummary);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.loadVisitsForDate(this.selectedVisitDate());
  }

  protected loadVisitsForDate(dateIso: string): void {
    this.visitsDateLoading.set(true);
    this.visitsDateError.set(null);
    this.api.getDashboardSiteVisitsByDate(dateIso).subscribe({
      next: (res) => {
        this.visitsByDateData.set(res);
        this.visitsDateLoading.set(false);
      },
      error: (err) => {
        this.visitsByDateData.set(null);
        this.visitsDateLoading.set(false);
        this.visitsDateError.set(
          err?.status === 404
            ? 'Site visits date API not found — restart Backend_RealEstate server.'
            : 'Could not load visits for this date.',
        );
      },
    });
  }

  protected onVisitDateChange(event: Event): void {
    event.stopPropagation();
    const val = (event.target as HTMLInputElement | null)?.value?.trim();
    if (val) {
      this.setVisitDate(val);
    }
  }

  protected setVisitDate(dateIso: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return;
    this.selectedVisitDate.set(dateIso);
    this.loadVisitsForDate(dateIso);
  }

  protected shiftVisitDate(deltaDays: number): void {
    const [y, m, d] = this.selectedVisitDate().split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    this.setVisitDate(dt.toISOString().slice(0, 10));
  }

  protected openVisitsModal(): void {
    this.visitsModalOpen.set(true);
    this.loadVisitsForDate(this.selectedVisitDate());
  }

  protected markVisitCompleted(v: DashboardDateVisitItem): void {
    if (this.completingVisitId() === v.id) return;
    this.completingVisitId.set(v.id);
    this.api.completeSiteVisit(v.id, {
      visitStatus: 'Completed',
      buyerInterest: v.buyerInterest || 'Warm',
      feedbackNotes: v.feedbackNotes || '',
    }).subscribe({
      next: () => {
        this.completingVisitId.set(null);
        this.toast.success(`Marked ${v.visitCode} as Completed`);
        this.load();
      },
      error: () => {
        this.completingVisitId.set(null);
        this.toast.error('Could not mark site visit completed');
      },
    });
  }

  protected scheduleVisitFromModal(): void {
    this.visitsModalOpen.set(false);
    this.createFlow.triggerCreate('site-visit');
    void this.router.navigateByUrl('/site-visits');
  }

  protected navigateFromModal(path: string[]): void {
    this.visitsModalOpen.set(false);
    void this.router.navigate(path);
  }

  protected formatInr(amount: number | undefined | null): string {
    return formatIndianCurrency(amount ?? 0);
  }

  protected formatBudgetRange(min?: number | null, max?: number | null): string {
    if (min && max) return `${this.formatInr(min)} - ${this.formatInr(max)}`;
    if (max) return `Up to ${this.formatInr(max)}`;
    if (min) return `From ${this.formatInr(min)}`;
    return 'Budget N/A';
  }

  protected formatShortDate(isoDate: string): string {
    try {
      const [y, m, d] = isoDate.split('-').map(Number);
      return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(
        new Date(Date.UTC(y, m - 1, d)),
      );
    } catch {
      return isoDate;
    }
  }

  protected formatTime(iso: string): string {
    try {
      return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  protected formatDateTime(iso: string): string {
    try {
      return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  protected visitStatusTagClass(status: string): string {
    if (status === 'Completed') return 'leads__tag--ok';
    if (status === 'Scheduled' || status === 'Rescheduled') return 'leads__tag--accent';
    if (status === 'NoShow' || status === 'Cancelled') return 'leads__tag--bad';
    return 'leads__tag--muted';
  }

  protected sourcePercent(count: number): number {
    const total = this.totalSourceCount();
    return total > 0 ? Math.round((count / total) * 100) : 0;
  }

  protected go(path: string): void {
    void this.router.navigateByUrl(path);
  }
}
