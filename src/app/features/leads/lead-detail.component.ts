import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import type { ActivityApiRecord, ActivityGroup } from '../../core/services/activities/activity-api.models';
import {
  type PropertyItem,
  RealEstateApiService,
  type UserListItem,
  type WhatsAppMessageItem,
} from '../../core/services/real-estate-api.service';
import { UserStatusSignalRService } from '../../core/services/user-status-signalr.service';
import { ToastService } from '../../core/toast/toast.service';
import { EntityActivityTimelineComponent } from '../../shared/components/entity-activity-timeline/entity-activity-timeline.component';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';

@Component({
  selector: 'app-lead-detail',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, CrmModalComponent, EntityActivityTimelineComponent],
  template: `
    <div class="re-page">
      <div class="mb-4">
        <a routerLink="/leads" class="leads__name-link text-sm">&larr; Back to Buyer Leads</a>
      </div>

      @if (lead(); as l) {
        <header class="re-head">
          <div>
            <p class="re-eyebrow">
              {{ l['leadCode'] }} · {{ l['leadSource'] }}
              @if (l['platform']) { · {{ formatPlatform(l['platform']) }} }
              @if (l['campaignName']) { ({{ l['campaignName'] }}) }
            </p>
            <h1 class="re-title">{{ l['fullName'] }}</h1>
            <p class="re-sub">{{ l['mobile'] }} @if (l['email']) { · {{ l['email'] }} } · Advisor: {{ l['leadOwnerName'] }}</p>
          </div>
          <div class="re-actions">
            <span class="leads__tag leads__tag--accent">{{ l['status'] }}</span>
            <button type="button" class="leads__btn leads__btn--solid" (click)="openScheduleVisit(null)">+ Schedule Site Visit</button>
          </div>
        </header>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="lg:col-span-2 flex flex-col gap-4">
            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Buyer Requirements</h2>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div><span class="text-xs block" style="color: var(--text-muted)">Looking For</span><strong>{{ l['lookingFor'] }}</strong></div>
                <div><span class="text-xs block" style="color: var(--text-muted)">Property Type</span><strong>{{ l['preferredPropertyType'] || 'Any' }}</strong></div>
                <div><span class="text-xs block" style="color: var(--text-muted)">BHK</span><strong>{{ l['preferredBhk'] || 'Any' }}</strong></div>
                <div><span class="text-xs block" style="color: var(--text-muted)">Budget</span><strong>{{ formatInr(l['budgetMin']) }} - {{ formatInr(l['budgetMax']) }}</strong></div>
              </div>
              <div class="mt-3 text-sm"><span class="text-xs" style="color: var(--text-muted)">Preferred Locations:</span> {{ l['preferredLocations'] || 'Any' }}</div>
              @if (l['notes']) {
                <div class="mt-2 text-sm" style="color: var(--text-muted)">{{ l['notes'] }}</div>
              }
            </section>

            <section class="card p-4">
              <div class="flex flex-wrap items-center justify-between mb-3 gap-2">
                <h2 class="text-sm font-bold">Buyer Qualification &amp; Ad Attribution</h2>
                <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.65rem; font-size: 0.75rem" (click)="editingQual.set(!editingQual())">
                  {{ editingQual() ? 'Cancel' : 'Edit Qualification' }}
                </button>
              </div>

              @if (editingQual()) {
                <form class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3 p-3 rounded border" style="border-color: var(--card-border)" (ngSubmit)="saveQualification()">
                  <label class="re-field">
                    <span class="re-label">Purchase Timeline</span>
                    <select class="re-control" [(ngModel)]="qualForm.purchaseTimeline" name="purchaseTimeline">
                      <option value="">Not specified</option>
                      <option value="Immediate (0-30 days)">Immediate (0-30 days)</option>
                      <option value="1-3 Months">1-3 Months</option>
                      <option value="3-6 Months">3-6 Months</option>
                      <option value="Just Exploring">Just Exploring</option>
                    </select>
                  </label>
                  <label class="re-field">
                    <span class="re-label">Buyer Purpose</span>
                    <select class="re-control" [(ngModel)]="qualForm.buyerPurpose" name="buyerPurpose">
                      <option value="">Not specified</option>
                      <option value="Self-Use">Self-Use</option>
                      <option value="Investment">Investment</option>
                      <option value="Rental Yield">Rental Yield</option>
                    </select>
                  </label>
                  <label class="re-field">
                    <span class="re-label">Financing Type</span>
                    <select class="re-control" [(ngModel)]="qualForm.financingType" name="financingType">
                      <option value="">Not specified</option>
                      <option value="Home Loan Required">Home Loan Required</option>
                      <option value="Self-Funded">Self-Funded</option>
                      <option value="Pre-Approved">Pre-Approved</option>
                    </select>
                  </label>
                  <label class="re-field">
                    <span class="re-label">Preferred Visit Slot</span>
                    <select class="re-control" [(ngModel)]="qualForm.preferredVisitSlot" name="preferredVisitSlot">
                      <option value="">Not specified</option>
                      <option value="Weekday">Weekday</option>
                      <option value="Saturday">Saturday</option>
                      <option value="Sunday">Sunday</option>
                    </select>
                  </label>
                  <div class="sm:col-span-2 flex justify-end gap-2">
                    <button type="submit" class="leads__btn leads__btn--solid" [disabled]="savingQual()">
                      {{ savingQual() ? 'Saving...' : 'Save Qualification' }}
                    </button>
                  </div>
                </form>
              } @else {
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div>
                    <span class="text-xs block" style="color: var(--text-muted)">Purchase Timeline</span>
                    <strong>{{ l['purchaseTimeline'] || '—' }}</strong>
                  </div>
                  <div>
                    <span class="text-xs block" style="color: var(--text-muted)">Buyer Purpose</span>
                    <strong>{{ l['buyerPurpose'] || '—' }}</strong>
                  </div>
                  <div>
                    <span class="text-xs block" style="color: var(--text-muted)">Financing Type</span>
                    <strong>{{ l['financingType'] || '—' }}</strong>
                  </div>
                  <div>
                    <span class="text-xs block" style="color: var(--text-muted)">Preferred Visit Slot</span>
                    <strong>{{ l['preferredVisitSlot'] || '—' }}</strong>
                  </div>
                </div>
              }

              <div class="mt-3 pt-3 border-t grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs" style="border-color: var(--card-border)">
                <div>
                  <span class="block" style="color: var(--text-muted)">Platform</span>
                  <span class="leads__tag leads__tag--muted mt-1 inline-block">{{ formatPlatform(l['platform']) }}</span>
                </div>
                <div>
                  <span class="block" style="color: var(--text-muted)">Ad / Form</span>
                  <strong class="block mt-1">{{ l['adName'] || l['adId'] || '—' }}</strong>
                  @if (l['formName'] || l['formId']) {
                    <span style="color: var(--text-muted)">Form: {{ l['formName'] || l['formId'] }}</span>
                  }
                </div>
                <div>
                  <span class="block" style="color: var(--text-muted)">Matched Campaign Property</span>
                  @if (l['matchedPropertyId']) {
                    <a [routerLink]="['/properties', l['matchedPropertyId']]" class="leads__name-link block mt-1">
                      {{ l['matchedPropertyCode'] }} · {{ l['matchedPropertyTitle'] }}
                    </a>
                  } @else {
                    <strong class="block mt-1">—</strong>
                  }
                </div>
              </div>

              @if (l['referralHeadline'] || l['referralSourceUrl']) {
                <div class="mt-2 p-2 rounded text-xs border" style="border-color: var(--card-border)">
                  <span style="color: var(--text-muted)">Click-to-WhatsApp Ad Referral:</span>
                  <strong class="ml-1">{{ l['referralHeadline'] || 'Ad Referral' }}</strong>
                  @if (l['referralSourceUrl']) {
                    <a [href]="l['referralSourceUrl']" target="_blank" rel="noopener noreferrer" class="leads__name-link ml-2">View Ad Link</a>
                  }
                </div>
              }

              @if (hasRawAnswers()) {
                <details class="mt-3 text-xs">
                  <summary class="cursor-pointer font-semibold" style="color: var(--text-muted)">View Raw Ad / Webhook Answers</summary>
                  <pre class="mt-2 p-2 rounded overflow-x-auto text-xs border" style="border-color: var(--card-border); background: var(--body-bg)">{{ formattedRawAnswers() }}</pre>
                </details>
              }
            </section>

            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Matching Available Properties ({{ matchingProperties().length }})</h2>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                @for (p of matchingProperties(); track p.id) {
                  <div class="p-3 rounded border flex flex-col justify-between gap-2" style="border-color: var(--card-border)">
                    <div>
                      <div class="flex items-center justify-between gap-2">
                        <span class="leads__tag leads__tag--muted">{{ p.propertyCode }}</span>
                        @if (p.localityMatch) { <span class="leads__tag leads__tag--ok">Locality Match</span> }
                      </div>
                      <a [routerLink]="['/properties', p.id]" class="leads__name-link block mt-1">{{ p.title }}</a>
                      <div class="text-xs" style="color: var(--text-muted)">{{ p.locality }}, {{ p.city }} · {{ p.bhkConfig }} · {{ p.carpetAreaSqft || '-' }} sq.ft</div>
                    </div>
                    <div class="flex items-center justify-between pt-2 border-t" style="border-color: var(--card-border)">
                      <strong>{{ formatInr(p.askingPrice) }}</strong>
                      <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.6rem" (click)="openScheduleVisit(p.id)">
                        Schedule Visit
                      </button>
                    </div>
                  </div>
                } @empty {
                  <p class="text-xs" style="color: var(--text-muted)">No matching available inventory found.</p>
                }
              </div>
            </section>

            <section class="card p-4">
              <h2 class="text-sm font-bold mb-3">Activity Timeline</h2>
              <div class="flex flex-col sm:flex-row gap-2 mb-3">
                <input class="re-control" [(ngModel)]="commentText" placeholder="Add a call log or buyer update note..." />
                <button type="button" class="leads__btn leads__btn--solid shrink-0" (click)="postComment()">Log Note</button>
              </div>
              <app-entity-activity-timeline [groups]="activityGroups()" />
            </section>
          </div>

          <div class="flex flex-col gap-4">
            <section class="card p-4">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h2 class="text-sm font-bold">WhatsApp Conversation</h2>
                  <p class="text-xs" style="color: var(--text-muted)">
                    {{ l['waProfileName'] || l['fullName'] }} · {{ l['waId'] || l['mobile'] || 'No WA ID' }}
                  </p>
                </div>
                @if (waWindowActive()) {
                  <span class="leads__tag leads__tag--ok" [title]="'Expires ' + (waWindowExpiry() | date:'short')">
                    24h/72h Free Reply Active
                  </span>
                } @else {
                  <span class="leads__tag leads__tag--muted" title="Outside Meta customer service window — template required on live API">
                    Window Inactive
                  </span>
                }
              </div>

              <div
                class="flex flex-col gap-2 p-3 rounded border overflow-y-auto mb-3"
                style="border-color: var(--card-border); background: var(--body-bg); max-height: 360px; min-height: 180px;"
              >
                @for (m of waMessages(); track m.id) {
                  <div
                    class="flex flex-col max-w-[85%] rounded-lg px-3 py-2 text-xs border"
                    [class.self-start]="m.direction === 'Inbound'"
                    [class.self-end]="m.direction !== 'Inbound'"
                    [style.border-color]="m.direction === 'Inbound' ? 'var(--card-border)' : 'var(--primary-color)'"
                    [style.background]="m.direction === 'Inbound' ? 'var(--surface)' : 'var(--primary-soft, var(--surface))'"
                  >
                    <div class="flex items-center justify-between gap-3 mb-1" style="color: var(--text-muted); font-size: 0.68rem;">
                      <strong>{{ m.direction === 'Inbound' ? (l['waProfileName'] || l['firstName']) : (m.sentByUserName || 'Advisor') }}</strong>
                      <span>{{ m.createdAt | date:'shortTime' }}</span>
                    </div>
                    <div class="whitespace-pre-wrap break-words">{{ m.body }}</div>
                    @if (m.direction !== 'Inbound') {
                      <div class="text-right mt-1" style="font-size: 0.65rem; color: var(--text-muted)">
                        {{ formatWaTicks(m.deliveryStatus) }}
                      </div>
                    }
                  </div>
                } @empty {
                  <div class="text-xs text-center my-auto py-6" style="color: var(--text-muted)">
                    No WhatsApp messages yet. Send a greeting or wait for an inbound message.
                  </div>
                }
              </div>

              <form class="flex flex-col sm:flex-row gap-2" (ngSubmit)="sendWhatsAppReply()">
                <input
                  class="re-control min-w-0 flex-1"
                  [(ngModel)]="waReplyText"
                  name="waReplyText"
                  placeholder="Type a WhatsApp reply..."
                  [disabled]="sendingWa()"
                />
                <button type="submit" class="leads__btn leads__btn--solid shrink-0" [disabled]="sendingWa() || !waReplyText.trim()">
                  {{ sendingWa() ? 'Sending...' : 'Send' }}
                </button>
              </form>
            </section>

            <section class="card p-4 h-fit">
              <h2 class="text-sm font-bold mb-3">Site Visits ({{ visits().length }})</h2>
              <div class="grid gap-2">
                @for (v of visits(); track v.id) {
                  <div class="p-3 rounded border text-xs" style="border-color: var(--card-border)">
                    <div class="flex justify-between font-semibold">
                      <span>{{ v.visitCode }}</span>
                      <span class="leads__tag leads__tag--accent">{{ v.visitStatus }}</span>
                    </div>
                    <div class="mt-1">{{ v.propertyTitle }} ({{ v.locality }})</div>
                    <div class="mt-1" style="color: var(--text-muted)">Advisor: {{ v.agentName }}</div>
                    @if (v.feedbackNotes) {
                      <div class="mt-1 italic">{{ v.feedbackNotes }}</div>
                    }
                  </div>
                } @empty {
                  <p class="text-xs" style="color: var(--text-muted)">No site visits scheduled yet.</p>
                }
              </div>
            </section>
          </div>
        </div>

        <app-crm-modal [open]="visitModalOpen()" title="Schedule Site Visit" size="sm" (dismiss)="visitModalOpen.set(false)">
          <form class="grid gap-3" (ngSubmit)="submitVisit()">
            <label class="re-field">
              <span class="re-label">Property *</span>
              <select class="re-control" [(ngModel)]="visitForm.propertyId" name="propertyId" required>
                @for (p of allProperties(); track p.id) {
                  <option [ngValue]="p.id">{{ p.propertyCode }} · {{ p.title }} ({{ p.locality }})</option>
                }
              </select>
            </label>
            <label class="re-field">
              <span class="re-label">Date &amp; Time *</span>
              <input type="datetime-local" class="re-control" [(ngModel)]="visitForm.scheduledAt" name="scheduledAt" required />
            </label>
            <label class="re-field">
              <span class="re-label">Advisor</span>
              <select class="re-control" [(ngModel)]="visitForm.agentId" name="agentId">
                <option [ngValue]="null">Unassigned</option>
                @for (u of users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }}</option> }
              </select>
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" [(ngModel)]="visitForm.pickupRequired" name="pickupRequired" />
              Buyer pickup required
            </label>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="leads__btn leads__btn--ghost" (click)="visitModalOpen.set(false)">Cancel</button>
              <button type="submit" class="leads__btn leads__btn--solid">Confirm Visit</button>
            </div>
          </form>
        </app-crm-modal>
      }
    </div>
  `,
})
export class LeadDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly signalR = inject(UserStatusSignalRService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly lead = signal<Record<string, unknown> | null>(null);
  protected readonly matchingProperties = signal<{ id: number; propertyCode: string; title: string; locality: string; city: string; bhkConfig: string; carpetAreaSqft?: number; askingPrice: number; localityMatch: boolean }[]>([]);
  protected readonly visits = signal<{ id: number; visitCode: string; propertyTitle: string; locality: string; visitStatus: string; feedbackNotes: string; agentName: string }[]>([]);
  protected readonly rawActivities = signal<ActivityApiRecord[]>([]);
  protected readonly waMessages = signal<WhatsAppMessageItem[]>([]);
  protected readonly waWindowActive = signal(false);
  protected readonly waWindowExpiry = signal<string | null>(null);
  protected readonly allProperties = signal<PropertyItem[]>([]);
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly visitModalOpen = signal(false);
  protected readonly editingQual = signal(false);
  protected readonly savingQual = signal(false);
  protected readonly sendingWa = signal(false);

  protected commentText = '';
  protected waReplyText = '';
  protected qualForm = {
    purchaseTimeline: '',
    buyerPurpose: '',
    financingType: '',
    preferredVisitSlot: '',
  };
  protected visitForm = {
    propertyId: 0,
    agentId: null as number | null,
    scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    pickupRequired: false,
  };

  protected readonly activityGroups = computed<ActivityGroup[]>(() =>
    this.rawActivities().map((a) => ({
      id: String(a.id),
      actorName: a.actorName || 'System',
      actorUserId: a.actorUserId,
      createdAt: a.createdAt,
      whenLabel: new Date(a.createdAt).toLocaleString('en-IN'),
      iconKind: a.actionType.includes('comment') ? 'comment' : a.actionType.includes('status') ? 'bolt' : 'edit',
      items: [{ ...a, whenLabel: new Date(a.createdAt).toLocaleString('en-IN') }],
    })),
  );

  private leadId = 0;

  ngOnInit(): void {
    this.leadId = Number(this.route.snapshot.paramMap.get('id'));
    this.load();
    this.api.getProperties().subscribe({ next: (p) => this.allProperties.set(p) });
    this.api.getAdvisors().subscribe({ next: (u) => this.users.set(u) });

    this.signalR.whatsappMessageReceived$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ev) => {
        if (ev.leadId === this.leadId) {
          this.refreshWhatsAppMessages();
          this.load();
        }
      });

    this.signalR.leadReEnquiry$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ev) => {
        if (ev.leadId === this.leadId) {
          this.load();
        }
      });
  }

  protected load(): void {
    this.api.getLead(this.leadId).subscribe({
      next: (res) => {
        this.lead.set(res);
        this.matchingProperties.set((res['matchingProperties'] as never[]) ?? []);
        this.visits.set((res['siteVisits'] as never[]) ?? []);
        this.rawActivities.set((res['activities'] as ActivityApiRecord[]) ?? []);
        this.waMessages.set((res['whatsappMessages'] as WhatsAppMessageItem[]) ?? []);
        this.waWindowActive.set(Boolean(res['isFreeReplyWindowActive']));
        this.waWindowExpiry.set((res['freeReplyWindowExpiresAt'] as string | null) ?? null);
        this.qualForm = {
          purchaseTimeline: String(res['purchaseTimeline'] ?? ''),
          buyerPurpose: String(res['buyerPurpose'] ?? ''),
          financingType: String(res['financingType'] ?? ''),
          preferredVisitSlot: String(res['preferredVisitSlot'] ?? ''),
        };
      },
    });
  }

  protected refreshWhatsAppMessages(): void {
    this.api.getLeadWhatsAppMessages(this.leadId).subscribe({
      next: (res) => {
        this.waMessages.set(res.messages ?? []);
        this.waWindowActive.set(Boolean(res.isWindowActive));
        this.waWindowExpiry.set(res.freeReplyWindowExpiresAt ?? null);
      },
    });
  }

  protected sendWhatsAppReply(): void {
    const body = this.waReplyText.trim();
    if (!body || this.sendingWa()) return;
    this.sendingWa.set(true);
    this.api.sendLeadWhatsAppMessage(this.leadId, { body, messageType: 'text' }).subscribe({
      next: (msg) => {
        this.waReplyText = '';
        this.waMessages.update((list) => [...list, msg]);
        this.sendingWa.set(false);
        this.toast.success('WhatsApp reply sent');
      },
      error: () => {
        this.sendingWa.set(false);
        this.toast.error('Failed to send WhatsApp reply');
      },
    });
  }

  protected saveQualification(): void {
    const current = this.lead();
    if (!current || this.savingQual()) return;
    this.savingQual.set(true);
    this.api.updateLead(this.leadId, {
      firstName: current['firstName'],
      lastName: current['lastName'],
      mobile: current['mobile'],
      email: current['email'],
      lookingFor: current['lookingFor'],
      preferredPropertyType: current['preferredPropertyType'],
      preferredLocations: current['preferredLocations'],
      budgetMin: current['budgetMin'],
      budgetMax: current['budgetMax'],
      preferredBhk: current['preferredBhk'],
      leadSource: current['leadSource'],
      campaignName: current['campaignName'],
      status: current['status'],
      lostReason: current['lostReason'],
      leadOwnerId: current['leadOwnerId'],
      nextFollowupAt: current['nextFollowupAt'],
      notes: current['notes'],
      ...this.qualForm,
    }).subscribe({
      next: () => {
        this.savingQual.set(false);
        this.editingQual.set(false);
        this.toast.success('Buyer qualification updated');
        this.load();
      },
      error: () => {
        this.savingQual.set(false);
        this.toast.error('Could not save qualification');
      },
    });
  }

  protected postComment(): void {
    if (!this.commentText.trim()) return;
    this.api.addComment('lead', this.leadId, this.commentText.trim()).subscribe({
      next: () => {
        this.commentText = '';
        this.toast.success('Note logged');
        this.load();
      },
    });
  }

  protected openScheduleVisit(propertyId: number | null): void {
    this.visitForm.propertyId = propertyId ?? this.allProperties()[0]?.id ?? 0;
    const ownerId = (this.lead()?.['leadOwnerId'] as number | null) ?? null;
    const matchedAdvisor = ownerId && this.users().some((u) => u.id === ownerId) ? ownerId : null;
    this.visitForm.agentId = matchedAdvisor ?? this.users()[0]?.id ?? null;
    this.visitModalOpen.set(true);
  }

  protected submitVisit(): void {
    if (!this.visitForm.propertyId) return;
    this.api.scheduleSiteVisit({
      leadId: this.leadId,
      propertyId: this.visitForm.propertyId,
      agentId: this.visitForm.agentId,
      scheduledAt: new Date(this.visitForm.scheduledAt).toISOString(),
      pickupRequired: this.visitForm.pickupRequired,
    }).subscribe({
      next: () => {
        this.toast.success('Site visit scheduled');
        this.visitModalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Could not schedule visit'),
    });
  }

  protected hasRawAnswers(): boolean {
    const raw = String(this.lead()?.['rawFormAnswersJson'] ?? '').trim();
    return Boolean(raw && raw !== '{}' && raw !== 'null');
  }

  protected formattedRawAnswers(): string {
    const raw = String(this.lead()?.['rawFormAnswersJson'] ?? '{}');
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }

  protected formatPlatform(val: unknown): string {
    const v = String(val ?? '').trim().toLowerCase();
    if (v === 'fb' || v === 'facebook') return 'Facebook Lead Ad';
    if (v === 'ig' || v === 'instagram') return 'Instagram Lead Ad';
    if (v === 'whatsapp') return 'WhatsApp Business';
    return v ? v.toUpperCase() : 'Direct / Manual';
  }

  protected formatWaTicks(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'read':
        return 'Read ✓✓';
      case 'delivered':
        return 'Delivered ✓✓';
      case 'failed':
        return 'Failed !';
      default:
        return 'Sent ✓';
    }
  }

  protected formatInr(v: unknown): string {
    return formatIndianCurrency(Number(v ?? 0));
  }
}
