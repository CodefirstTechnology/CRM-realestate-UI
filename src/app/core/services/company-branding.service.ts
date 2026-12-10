import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, of, take, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { SKIP_USER_ID_QUERY } from '../http/skip-user-id-query.context';

const STORAGE_KEY = 're_crm_company_branding';

export interface CompanyBrandingState {
  brandName: string;
  companyName: string;
  tagline: string;
  reraRegNo: string;
  logoContentType: string;
  logoBase64: string | null;
  faviconContentType: string;
  faviconBase64: string | null;
}

@Injectable({ providedIn: 'root' })
export class CompanyBrandingService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly brandName = signal('PropEdge Realty');
  private readonly companyName = signal('PropEdge Realty Advisors Pvt. Ltd.');
  private readonly tagline = signal('Real Estate Property Dealing CRM');
  private readonly reraRegNo = signal('');
  private readonly logoContentType = signal('');
  private readonly logoBase64 = signal<string | null>(null);
  private readonly faviconContentType = signal('');
  private readonly faviconBase64 = signal<string | null>(null);

  readonly logoUrl = computed(() => {
    const base64 = this.logoBase64();
    const contentType = this.logoContentType();
    return base64 && contentType ? `data:${contentType};base64,${base64}` : null;
  });

  readonly faviconUrl = computed(() => {
    const base64 = this.faviconBase64();
    const contentType = this.faviconContentType();
    return base64 && contentType ? `data:${contentType};base64,${base64}` : null;
  });

  readonly brandLabel = computed(() => this.brandName().trim() || this.companyName().trim() || 'PropEdge Realty');
  readonly taglineLabel = computed(() => this.tagline().trim());
  readonly reraLabel = computed(() => this.reraRegNo().trim());

  init(): void {
    this.restoreFromStorage();
    this.applyToDocument();
    this.refresh();
  }

  refresh(): void {
    const base = environment.apiUrl.replace(/\/$/, '');
    const url = this.auth.token() ? `${base}/company-profile` : `${base}/company-profile/branding`;
    const ctx = this.auth.token() ? undefined : new HttpContext().set(SKIP_USER_ID_QUERY, true);

    this.http.get<Record<string, unknown>>(url, ctx ? { context: ctx } : {}).pipe(
      take(1),
      map((o) => ({
        brandName: String(o?.['brandName'] ?? 'PropEdge Realty').trim(),
        companyName: String(o?.['companyName'] ?? '').trim(),
        tagline: String(o?.['tagline'] ?? '').trim(),
        reraRegNo: String(o?.['reraRegNo'] ?? '').trim(),
        logoContentType: String(o?.['logoContentType'] ?? '').trim(),
        logoBase64: (o?.['logoBase64'] as string | null) || null,
        faviconContentType: String(o?.['faviconContentType'] ?? '').trim(),
        faviconBase64: (o?.['faviconBase64'] as string | null) || null,
      })),
      tap((b) => this.applyBranding(b)),
      catchError(() => of(null)),
    ).subscribe();
  }

  applyBranding(b: CompanyBrandingState): void {
    this.brandName.set(b.brandName);
    this.companyName.set(b.companyName);
    this.tagline.set(b.tagline);
    this.reraRegNo.set(b.reraRegNo);
    this.logoContentType.set(b.logoContentType);
    this.logoBase64.set(b.logoBase64);
    this.faviconContentType.set(b.faviconContentType);
    this.faviconBase64.set(b.faviconBase64);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
    } catch {}
    this.applyToDocument();
  }

  private applyToDocument(): void {
    const label = this.brandLabel();
    document.title = `${label} · Real Estate CRM`;
    const favicon = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
    if (!favicon) return;
    const fUrl = this.faviconUrl();
    if (fUrl) {
      favicon.type = this.faviconContentType() || 'image/png';
      favicon.href = fUrl;
    }
  }

  private restoreFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CompanyBrandingState;
      if (parsed && typeof parsed === 'object') this.applyBranding(parsed);
    } catch {}
  }
}
