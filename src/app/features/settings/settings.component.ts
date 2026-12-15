import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import type { PermissionModuleGroup, RoleDetail, RoleListItem } from '../../core/auth/permission.models';
import { CompanyBrandingService } from '../../core/services/company-branding.service';
import {
  type CompanyProfileData,
  type LocalityItem,
  RealEstateApiService,
  type UserListItem,
} from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Agency Administration</p>
          <h1 class="re-title">Settings</h1>
          <p class="re-sub">Agency profile &amp; RERA branding, users &amp; roles, localities, and Meta/WhatsApp webhooks.</p>
        </div>
      </header>

      <div class="re-tabs mb-4">
        <button type="button" class="re-tab" [class.is-active]="tab() === 'agency'" (click)="tab.set('agency')">Agency Profile</button>
        <button type="button" class="re-tab" [class.is-active]="tab() === 'users'" (click)="tab.set('users')">Users &amp; Roles</button>
        <button type="button" class="re-tab" [class.is-active]="tab() === 'localities'" (click)="tab.set('localities')">Localities Master</button>
        <button type="button" class="re-tab" [class.is-active]="tab() === 'webhooks'" (click)="tab.set('webhooks')">Meta &amp; WhatsApp Webhooks</button>
      </div>

      @if (tab() === 'agency') {
        <section class="card p-4 sm:p-5">
          <h2 class="text-base font-bold mb-4">Company / Agency Profile</h2>
          <form class="re-form-grid" (ngSubmit)="saveAgency()">
            <label class="re-field">
              <span class="re-label">Brand Display Name</span>
              <input class="re-control" [(ngModel)]="agency.brandName" name="brandName" />
            </label>
            <label class="re-field">
              <span class="re-label">Registered Legal Name</span>
              <input class="re-control" [(ngModel)]="agency.companyName" name="companyName" />
            </label>
            <label class="re-field">
              <span class="re-label">RERA Registration No</span>
              <input class="re-control" [(ngModel)]="agency.reraRegNo" name="reraRegNo" />
            </label>
            <label class="re-field">
              <span class="re-label">GSTIN</span>
              <input class="re-control" [(ngModel)]="agency.gstin" name="gstin" />
            </label>
            <label class="re-field">
              <span class="re-label">Contact Phone</span>
              <input class="re-control" [(ngModel)]="agency.contactNumber" name="contactNumber" />
            </label>
            <label class="re-field">
              <span class="re-label">Email</span>
              <input class="re-control" [(ngModel)]="agency.email" name="email" />
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Office Address</span>
              <input class="re-control" [(ngModel)]="agency.address" name="address" />
            </label>
            <label class="re-field">
              <span class="re-label">Bank Name</span>
              <input class="re-control" [(ngModel)]="agency.bankName" name="bankName" />
            </label>
            <label class="re-field">
              <span class="re-label">Account Number</span>
              <input class="re-control" [(ngModel)]="agency.accountNumber" name="accountNumber" />
            </label>
            <label class="re-field">
              <span class="re-label">IFSC Code</span>
              <input class="re-control" [(ngModel)]="agency.ifscCode" name="ifscCode" />
            </label>
            <label class="re-field">
              <span class="re-label">Signatory Name</span>
              <input class="re-control" [(ngModel)]="agency.signatoryName" name="signatoryName" />
            </label>
            <label class="re-field re-field--full">
              <span class="re-label">Agency Logo (PNG/JPG)</span>
              <input type="file" accept="image/*" class="re-control" (change)="onLogoUpload($event)" />
            </label>
            <div class="re-field re-field--full flex justify-end pt-2">
              <button type="submit" class="leads__btn leads__btn--solid">Save Agency Profile</button>
            </div>
          </form>
        </section>
      }

      @if (tab() === 'users') {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section class="card p-4">
            <h2 class="text-sm font-bold mb-3">Team Members</h2>
            <div class="grid gap-2 mb-4">
              @for (u of users(); track u.id) {
                <div class="p-3 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm" style="border-color: var(--card-border)">
                  <div class="min-w-0">
                    <strong>{{ u.fullName }}</strong>
                    <div class="text-xs break-all" style="color: var(--text-muted)">{{ u.email }} · {{ u.phone }}</div>
                  </div>
                  <select class="leads__status-select w-full sm:w-auto" [ngModel]="u.roleId" (ngModelChange)="changeUserRole(u, $event)">
                    @for (r of roles(); track r.id) { <option [ngValue]="r.id">{{ r.name }}</option> }
                  </select>
                </div>
              }
            </div>

            <h3 class="text-sm font-bold mb-2">Add User</h3>
            <form class="re-form-grid" (ngSubmit)="createUser()">
              <input class="re-control" [(ngModel)]="newUser.fullName" name="uName" placeholder="Full Name" required />
              <input class="re-control" [(ngModel)]="newUser.email" name="uEmail" placeholder="Email" required />
              <input class="re-control" [(ngModel)]="newUser.phone" name="uPhone" placeholder="Mobile" />
              <input type="password" class="re-control" [(ngModel)]="newUser.password" name="uPass" placeholder="Password (min 6)" required />
              <select class="re-control" [(ngModel)]="newUser.roleId" name="uRole">
                @for (r of roles(); track r.id) { <option [ngValue]="r.id">{{ r.name }}</option> }
              </select>
              <button type="submit" class="leads__btn leads__btn--solid">+ Create User</button>
            </form>
          </section>

          <section class="card p-4">
            <h2 class="text-sm font-bold mb-3">Roles &amp; Permissions</h2>
            <div class="flex flex-wrap gap-2 mb-3">
              @for (r of roles(); track r.id) {
                <button type="button" class="re-tab" [class.is-active]="selectedRole()?.id === r.id" (click)="selectRole(r.id)">
                  {{ r.name }} ({{ r.assignedUserCount }})
                </button>
              }
            </div>
            @if (selectedRole(); as rd) {
              <div class="grid gap-3 max-h-[420px] overflow-y-auto pr-1">
                @for (grp of permissionGroups(); track grp.module) {
                  <div class="p-3 rounded border" style="border-color: var(--card-border)">
                    <div class="text-xs font-bold uppercase mb-2" style="color: var(--text-muted)">{{ grp.module }}</div>
                    <div class="flex flex-wrap gap-3">
                      @for (p of grp.permissions; track p.id) {
                        <label class="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input type="checkbox" [checked]="hasRolePerm(p.id)" (change)="toggleRolePerm(p.id, p.code)" />
                          {{ p.action }}
                        </label>
                      }
                    </div>
                  </div>
                }
              </div>
              <div class="flex justify-end pt-3">
                <button type="button" class="leads__btn leads__btn--solid" (click)="saveRolePermissions()">Save Role Permissions</button>
              </div>
            }
          </section>
        </div>
      }

      @if (tab() === 'localities') {
        <section class="card p-4 sm:p-5">
          <h2 class="text-base font-bold mb-3">Localities &amp; Micro-Markets</h2>
          <form class="flex flex-wrap gap-2 mb-4" (ngSubmit)="addLocality()">
            <input class="re-control w-full sm:max-w-[200px]" [(ngModel)]="newLoc.name" name="lName" placeholder="Locality (e.g. Baner)" required />
            <input class="re-control w-full sm:max-w-[160px]" [(ngModel)]="newLoc.city" name="lCity" placeholder="City" required />
            <input class="re-control w-full sm:max-w-[160px]" [(ngModel)]="newLoc.state" name="lState" placeholder="State" />
            <input class="re-control w-full sm:max-w-[120px]" [(ngModel)]="newLoc.pincode" name="lPin" placeholder="Pincode" />
            <button type="submit" class="leads__btn leads__btn--solid w-full sm:w-auto">+ Add Locality</button>
          </form>
          <div class="leads__scroll">
            <table class="leads__table leads__table--sticky">
              <thead><tr><th>Locality</th><th>City</th><th>State</th><th>Pincode</th><th>Action</th></tr></thead>
              <tbody>
                @for (loc of localities(); track loc.id) {
                  <tr>
                    <td><strong>{{ loc.name }}</strong></td>
                    <td>{{ loc.city }}</td>
                    <td>{{ loc.state || '—' }}</td>
                    <td>{{ loc.pincode || '—' }}</td>
                    <td><button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="deleteLocality(loc.id)">Remove</button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (tab() === 'webhooks') {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          @for (src of webhookSources(); track src['id']) {
            <section class="card p-4">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 class="text-sm font-bold">{{ src['name'] }}</h2>
                <label class="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" [(ngModel)]="src['isEnabled']" />
                  <span class="leads__tag" [class]="src['isEnabled'] ? 'leads__tag--ok' : 'leads__tag--muted'">
                    {{ src['isEnabled'] ? 'Enabled' : 'Disabled' }}
                  </span>
                </label>
              </div>
              <div class="grid gap-3 text-sm">
                <div class="min-w-0">
                  <span class="re-label block">Webhook Endpoint</span>
                  <code class="text-xs block p-2 rounded border break-all" style="border-color: var(--card-border)">{{ src['webhookUrl'] }}</code>
                </div>
                <label class="re-field">
                  <span class="re-label">Verify Token</span>
                  <input class="re-control" [(ngModel)]="src['verifyToken']" />
                </label>
                @if (src['code'] === 'whatsapp') {
                  <label class="re-field">
                    <span class="re-label">WhatsApp Phone Number ID</span>
                    <input class="re-control" [(ngModel)]="src['phoneNumberId']" placeholder="e.g. 105928374650192" />
                  </label>
                }
                <label class="re-field">
                  <span class="re-label">
                    {{ src['code'] === 'whatsapp' ? 'Cloud API Permanent Access Token' : 'Meta Page Access Token' }}
                    @if (src['hasSecret']) {
                      <span class="leads__tag leads__tag--ok ml-1">Configured</span>
                    }
                  </span>
                  <input
                    type="password"
                    class="re-control"
                    [(ngModel)]="src['secretOrApiKey']"
                    [placeholder]="src['hasSecret'] ? 'Configured — leave blank to keep existing' : 'Enter Access Token'"
                  />
                </label>
                <label class="re-field">
                  <span class="re-label">Default Campaign Name</span>
                  <input class="re-control" [(ngModel)]="src['defaultCampaignName']" />
                </label>
                <div class="p-3 rounded border grid gap-2" style="border-color: var(--card-border)">
                  <span class="re-label">Local Webhook Simulator (Deduplication &amp; Thread Test)</span>
                  <input class="re-control" [(ngModel)]="webhookTestPhone" placeholder="+919822998877" />
                  <div class="flex flex-wrap gap-2">
                    <button type="button" class="leads__btn leads__btn--ghost" (click)="simulateWebhook(src['code'] + '', false)">
                      Test New Lead
                    </button>
                    <button type="button" class="leads__btn leads__btn--ghost" (click)="simulateWebhook(src['code'] + '', true)">
                      Test Follow-up Reply (Existing Phone)
                    </button>
                  </div>
                </div>
                <div class="flex justify-end pt-1">
                  <button type="button" class="leads__btn leads__btn--solid" (click)="saveWebhook(src)">Save Settings</button>
                </div>
              </div>
            </section>
          }
        </div>
      }
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly auth = inject(AuthService);
  private readonly branding = inject(CompanyBrandingService);
  private readonly toast = inject(ToastService);

  protected readonly tab = signal<'agency' | 'users' | 'localities' | 'webhooks'>('agency');
  protected readonly users = signal<UserListItem[]>([]);
  protected readonly roles = signal<RoleListItem[]>([]);
  protected readonly permissionGroups = signal<PermissionModuleGroup[]>([]);
  protected readonly selectedRole = signal<RoleDetail | null>(null);
  protected readonly localities = signal<LocalityItem[]>([]);
  protected readonly webhookSources = signal<Record<string, unknown>[]>([]);
  protected webhookTestPhone = '+919822998877';

  protected agency: CompanyProfileData = {
    brandName: '',
    companyName: '',
    tagline: '',
    reraRegNo: '',
    gstin: '',
    logoContentType: '',
    logoBase64: null,
    faviconContentType: '',
    faviconBase64: null,
    address: '',
    contactNumber: '',
    email: '',
    website: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branchName: '',
    signatoryName: '',
    signatoryMobile: '',
    jurisdiction: '',
    terms: [],
  };

  protected newUser = { fullName: '', email: '', phone: '', password: '', roleId: 1 };
  protected newLoc = { name: '', city: 'Pune', state: 'Maharashtra', pincode: '' };

  ngOnInit(): void {
    this.api.getCompanyProfile().subscribe({ next: (p) => (this.agency = p), error: () => {} });
    this.loadUsersAndRoles();
    this.loadLocalities();
    this.loadWebhooks();
  }

  protected loadUsersAndRoles(): void {
    this.api.getUsers().subscribe({ next: (u) => this.users.set(u), error: () => {} });
    this.api.getRoles().subscribe({
      next: (r) => {
        this.roles.set(r);
        if (r.length && !this.selectedRole()) this.selectRole(r[0].id);
      },
      error: () => {},
    });
    this.api.getPermissions().subscribe({ next: (pg) => this.permissionGroups.set(pg), error: () => {} });
  }

  protected selectRole(id: number): void {
    this.api.getRoleDetail(id).subscribe({ next: (d) => this.selectedRole.set(d) });
  }

  protected hasRolePerm(permId: number): boolean {
    return (this.selectedRole()?.permissions ?? []).some((p) => p.permissionId === permId);
  }

  protected toggleRolePerm(permId: number, code: string): void {
    const rd = this.selectedRole();
    if (!rd) return;
    const exists = rd.permissions.some((p) => p.permissionId === permId);
    const next = exists
      ? rd.permissions.filter((p) => p.permissionId !== permId)
      : [...rd.permissions, { permissionId: permId, code, accessScope: 2 }];
    this.selectedRole.set({ ...rd, permissions: next });
  }

  protected saveRolePermissions(): void {
    const rd = this.selectedRole();
    if (!rd) return;
    this.api.updateRolePermissions(rd.id, rd.permissions).subscribe({
      next: (updated) => {
        this.selectedRole.set(updated);
        this.toast.success('Role permissions saved');
      },
    });
  }

  protected changeUserRole(u: UserListItem, roleId: number): void {
    this.api.updateUser(u.id, { roleId }).subscribe({
      next: () => {
        this.toast.success('User role updated');
        this.loadUsersAndRoles();
      },
    });
  }

  protected createUser(): void {
    this.auth.register(this.newUser).subscribe({
      next: (res) => {
        if (res.ok) {
          this.toast.success('User created');
          this.newUser = { fullName: '', email: '', phone: '', password: '', roleId: 1 };
          this.loadUsersAndRoles();
        } else {
          this.toast.error(res.error ?? 'Could not create user');
        }
      },
    });
  }

  protected onLogoUpload(ev: Event): void {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const parts = result.split(',');
      if (parts.length === 2) {
        this.agency.logoBase64 = parts[1];
        this.agency.logoContentType = file.type || 'image/png';
      }
    };
    reader.readAsDataURL(file);
  }

  protected saveAgency(): void {
    this.api.updateCompanyProfile(this.agency as unknown as Record<string, unknown>).subscribe({
      next: (updated) => {
        this.agency = updated;
        this.branding.refresh();
        this.toast.success('Agency profile updated');
      },
      error: () => this.toast.error('Failed to save agency profile'),
    });
  }

  protected loadLocalities(): void {
    this.api.getLocalities().subscribe({ next: (rows) => this.localities.set(rows), error: () => {} });
  }

  protected addLocality(): void {
    if (!this.newLoc.name.trim() || !this.newLoc.city.trim()) return;
    this.api.createLocality(this.newLoc).subscribe({
      next: () => {
        this.toast.success('Locality added');
        this.newLoc = { name: '', city: 'Pune', state: 'Maharashtra', pincode: '' };
        this.loadLocalities();
      },
    });
  }

  protected deleteLocality(id: number): void {
    this.api.deleteLocality(id).subscribe({
      next: () => {
        this.toast.success('Locality removed');
        this.loadLocalities();
      },
    });
  }

  protected loadWebhooks(): void {
    this.api.getWebhookSources().subscribe({ next: (res) => this.webhookSources.set(res.sources), error: () => {} });
  }

  protected saveWebhook(src: Record<string, unknown>): void {
    this.api.updateWebhookSource(Number(src['id']), {
      isEnabled: Boolean(src['isEnabled']),
      verifyToken: src['verifyToken'],
      phoneNumberId: src['phoneNumberId'],
      secretOrApiKey: src['secretOrApiKey'] || undefined,
      defaultCampaignName: src['defaultCampaignName'],
      assignedUserIds: src['assignedUserIds'] ?? [],
    }).subscribe({
      next: () => {
        src['secretOrApiKey'] = '';
        this.loadWebhooks();
        this.toast.success('Webhook configuration saved');
      },
    });
  }

  protected simulateWebhook(code: string, isFollowUp = false): void {
    const provider = code === 'whatsapp' ? 'whatsapp' : 'meta';
    const phone = (this.webhookTestPhone || '+919822998877').trim();
    const suffix = Date.now().toString().slice(-4);
    const payload: Record<string, unknown> = provider === 'whatsapp'
      ? {
          fullName: 'WhatsApp Demo Buyer',
          mobile: phone,
          waId: phone.replace(/\D/g, ''),
          waProfileName: 'WhatsApp Demo Buyer',
          lookingFor: 'Buy',
          preferredPropertyType: 'Flat',
          preferredLocations: 'Baner',
          budgetMax: 15000000,
          purchaseTimeline: 'Immediate (0-30 days)',
          buyerPurpose: 'Self-Use',
          financingType: 'Home Loan Required',
          preferredVisitSlot: 'Saturday',
          referralHeadline: isFollowUp ? undefined : '3 BHK Luxury Residences in Baner',
          notes: isFollowUp
            ? `Follow-up reply (${suffix}): Hi, please confirm Saturday 11 AM site visit.`
            : `Initial CTWA enquiry (${suffix}): Interested in 3 BHK brochure & floor plan.`,
        }
      : {
          fullName: 'Meta Demo Buyer',
          mobile: phone,
          email: isFollowUp ? undefined : 'meta.buyer@example.com',
          platform: 'ig',
          adName: 'Baner Skyline Carousel',
          formName: '3 BHK Instant Form',
          lookingFor: 'Buy',
          preferredPropertyType: 'Flat',
          preferredLocations: 'Baner',
          budgetMin: 12000000,
          budgetMax: 16500000,
          purchaseTimeline: '1-3 Months',
          buyerPurpose: 'Investment',
          financingType: 'Pre-Approved',
          preferredVisitSlot: 'Sunday',
          notes: isFollowUp
            ? `Re-enquiry (${suffix}): Requested updated payment schedule.`
            : `Meta Lead Ad (${suffix}): Full qualification submitted.`,
        };

    this.api.testWebhookLead(provider, payload).subscribe({
      next: (res: unknown) => {
        const data = (res ?? {}) as Record<string, unknown>;
        if (data['isDuplicateEvent']) {
          this.toast.success(`Duplicate ${provider} event ignored safely.`);
        } else if (data['isNewLead'] === false) {
          this.toast.success(`Matched existing lead #${data['leadId']} — appended ${provider} update without duplicate!`);
        } else {
          this.toast.success(`Test ${provider} lead #${data['leadId'] ?? ''} ingested via round-robin!`);
        }
        this.loadWebhooks();
      },
    });
  }
}
