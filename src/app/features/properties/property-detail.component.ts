import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { RealEstateApiService } from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';
import { formatIndianCurrency } from '../../shared/utils/format-inr.util';

@Component({
  selector: 'app-property-detail',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `
    <div class="re-page">
      <div class="mb-4">
        <a routerLink="/properties" class="leads__name-link text-sm">&larr; Back to Properties</a>
      </div>

      @if (property(); as p) {
        <header class="re-head">
          <div>
            <p class="re-eyebrow">{{ p['propertyCode'] }} · {{ p['propertyType'] }} ({{ p['transactionType'] }})</p>
            <h1 class="re-title">{{ p['title'] }}</h1>
            <p class="re-sub">{{ p['projectName'] }} · {{ p['locality'] }}, {{ p['city'] }} {{ p['pincode'] }}</p>
          </div>
          <div class="re-actions">
            <span class="leads__tag leads__tag--ok">{{ p['status'] }}</span>
            <strong class="text-xl">{{ formatInr(p['askingPrice']) }}</strong>
          </div>
        </header>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section class="card p-4 lg:col-span-2">
            <h2 class="text-sm font-bold mb-3">Specifications &amp; RERA Details</h2>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div><span class="text-xs block" style="color: var(--text-muted)">BHK Config</span><strong>{{ p['bhkConfig'] || '—' }}</strong></div>
              <div><span class="text-xs block" style="color: var(--text-muted)">Carpet Area</span><strong>{{ p['carpetAreaSqft'] || '—' }} sq.ft</strong></div>
              <div><span class="text-xs block" style="color: var(--text-muted)">Built-up Area</span><strong>{{ p['builtupAreaSqft'] || '—' }} sq.ft</strong></div>
              <div><span class="text-xs block" style="color: var(--text-muted)">RERA Reg No</span><strong>{{ p['reraNumber'] || '—' }}</strong></div>
              <div><span class="text-xs block" style="color: var(--text-muted)">Facing / Floor</span><strong>{{ p['facing'] || '—' }} / {{ p['floorNumber'] || '—' }}</strong></div>
              <div><span class="text-xs block" style="color: var(--text-muted)">Owner Contact</span><strong>{{ p['ownerName'] || '—' }}</strong></div>
            </div>
            <p class="text-sm mt-4" style="color: var(--text-muted)">{{ p['description'] || 'No additional description.' }}</p>

            <h3 class="text-sm font-bold mt-6 mb-2">Media &amp; Brochure Links</h3>
            <div class="flex flex-col sm:flex-row gap-2 mb-3">
              <input class="re-control" [(ngModel)]="newMediaTitle" placeholder="Title (e.g. Floor Plan)" />
              <input class="re-control" [(ngModel)]="newMediaUrl" placeholder="https://..." />
              <button type="button" class="leads__btn leads__btn--solid shrink-0" (click)="addMedia()">Add</button>
            </div>
            <div class="grid gap-2">
              @for (m of mediaList(); track m.id) {
                <div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded border text-sm" style="border-color: var(--card-border)">
                  <a [href]="m.url" target="_blank" class="leads__name-link break-all min-w-0">{{ m.title || m.mediaType }}</a>
                  <button type="button" class="leads__btn leads__btn--danger shrink-0" style="padding: 0.2rem 0.5rem" (click)="removeMedia(m.id)">Remove</button>
                </div>
              } @empty {
                <p class="text-xs" style="color: var(--text-muted)">No media links added.</p>
              }
            </div>
          </section>

          <section class="card p-4">
            <h2 class="text-sm font-bold mb-3">Auto-Matched Buyer Leads ({{ matchedLeads().length }})</h2>
            <div class="grid gap-2">
              @for (l of matchedLeads(); track l.id) {
                <div class="p-3 rounded border" style="border-color: var(--card-border)">
                  <div class="flex items-center justify-between">
                    <a [routerLink]="['/leads', l.id]" class="leads__name-link">{{ l.leadName }}</a>
                    <span class="leads__tag leads__tag--accent">{{ l.status }}</span>
                  </div>
                  <div class="text-xs mt-1" style="color: var(--text-muted)">
                    {{ l.mobile }} · Budget: {{ formatInr(l.budgetMin) }} - {{ formatInr(l.budgetMax) }}
                  </div>
                  @if (l.localityMatch) {
                    <span class="leads__tag leads__tag--ok mt-1">Locality Match</span>
                  }
                </div>
              } @empty {
                <p class="text-xs" style="color: var(--text-muted)">No matching active buyer leads found.</p>
              }
            </div>

            <h2 class="text-sm font-bold mt-6 mb-3">Scheduled Site Visits ({{ visits().length }})</h2>
            <div class="grid gap-2">
              @for (v of visits(); track v.id) {
                <div class="p-2.5 rounded border text-xs" style="border-color: var(--card-border)">
                  <div class="font-semibold">{{ v.visitCode }} · {{ v.leadName }}</div>
                  <div style="color: var(--text-muted)">{{ v.visitStatus }} · Advisor: {{ v.agentName }}</div>
                </div>
              } @empty {
                <p class="text-xs" style="color: var(--text-muted)">No site visits scheduled yet.</p>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class PropertyDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);

  protected readonly property = signal<Record<string, unknown> | null>(null);
  protected readonly mediaList = signal<{ id: number; mediaType: string; title: string; url: string }[]>([]);
  protected readonly matchedLeads = signal<{ id: number; leadName: string; mobile: string; budgetMin: number; budgetMax: number; status: string; localityMatch: boolean }[]>([]);
  protected readonly visits = signal<{ id: number; visitCode: string; leadName: string; visitStatus: string; agentName: string }[]>([]);

  protected newMediaTitle = '';
  protected newMediaUrl = '';
  private propertyId = 0;

  ngOnInit(): void {
    this.propertyId = Number(this.route.snapshot.paramMap.get('id'));
    this.load();
  }

  protected load(): void {
    this.api.getProperty(this.propertyId).subscribe({
      next: (res) => {
        this.property.set(res);
        this.mediaList.set((res['media'] as never[]) ?? []);
        this.matchedLeads.set((res['matchedLeads'] as never[]) ?? []);
        this.visits.set((res['siteVisits'] as never[]) ?? []);
      },
    });
  }

  protected addMedia(): void {
    if (!this.newMediaUrl.trim()) return;
    this.api.addPropertyMedia(this.propertyId, { mediaType: 'Image', title: this.newMediaTitle, url: this.newMediaUrl }).subscribe({
      next: () => {
        this.newMediaTitle = '';
        this.newMediaUrl = '';
        this.toast.success('Media added');
        this.load();
      },
    });
  }

  protected removeMedia(mediaId: number): void {
    this.api.removePropertyMedia(this.propertyId, mediaId).subscribe({
      next: () => {
        this.toast.success('Media removed');
        this.load();
      },
    });
  }

  protected formatInr(v: unknown): string {
    return formatIndianCurrency(Number(v ?? 0));
  }
}
