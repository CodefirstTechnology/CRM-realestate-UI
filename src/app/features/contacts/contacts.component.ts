import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { CrmModalComponent } from '../../core/modal/crm-modal.component';
import { PermissionService } from '../../core/services/permission.service';
import { type ContactItem, RealEstateApiService } from '../../core/services/real-estate-api.service';
import { ToastService } from '../../core/toast/toast.service';

@Component({
  selector: 'app-contacts',
  standalone: true,
  imports: [FormsModule, CrmModalComponent],
  template: `
    <div class="re-page">
      <header class="re-head">
        <div>
          <p class="re-eyebrow">Directory</p>
          <h1 class="re-title">Contacts</h1>
          <p class="re-sub">Buyers, Property Owners, Investors, and RERA Channel Partners.</p>
        </div>
        <div class="re-actions">
          @if (perms.has('contacts.create')) {
            <button type="button" class="leads__btn leads__btn--solid" (click)="openCreate()">+ Add Contact</button>
          }
        </div>
      </header>

      <section class="card leads__toolbar justify-between">
        <div class="re-tabs">
          <button type="button" class="re-tab" [class.is-active]="typeFilter === ''" (click)="setType('')">All</button>
          @for (t of contactTypes; track t) {
            <button type="button" class="re-tab" [class.is-active]="typeFilter === t" (click)="setType(t)">{{ t }}</button>
          }
        </div>
        <label class="leads__search w-full sm:max-w-[300px]">
          <input class="leads__input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search name, mobile, locality..." />
        </label>
      </section>

      <section class="card leads__table-wrap">
        <div class="leads__scroll">
          <table class="leads__table leads__table--sticky">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Mobile</th>
                <th>Email</th>
                <th>Locality / City</th>
                <th>PAN / RERA ID</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (c of contacts(); track c.id) {
                <tr>
                  <td><strong>{{ c.fullName }}</strong></td>
                  <td><span class="leads__tag leads__tag--accent">{{ c.contactType }}</span></td>
                  <td>{{ c.mobile }}</td>
                  <td>{{ c.email || '—' }}</td>
                  <td>{{ c.locality }}{{ c.city ? ', ' + c.city : '' }}</td>
                  <td>{{ c.reraBrokerId || c.panNumber || '—' }}</td>
                  <td>
                    <div class="flex gap-2">
                      @if (perms.has('contacts.edit')) {
                        <button type="button" class="leads__btn leads__btn--ghost" style="padding: 0.25rem 0.5rem" (click)="openEdit(c)">Edit</button>
                      }
                      @if (perms.has('contacts.delete')) {
                        <button type="button" class="leads__btn leads__btn--danger" style="padding: 0.25rem 0.5rem" (click)="remove(c)">Delete</button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center p-6" style="color: var(--text-muted)">No contacts found.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <app-crm-modal [open]="modalOpen()" [title]="editingId() ? 'Edit Contact' : 'New Contact'" size="md" (dismiss)="modalOpen.set(false)">
        <form class="re-form-grid" (ngSubmit)="save()">
          <label class="re-field">
            <span class="re-label">Contact Type</span>
            <select class="re-control" [(ngModel)]="form.contactType" name="contactType">
              @for (t of contactTypes; track t) { <option [value]="t">{{ t }}</option> }
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">Salutation</span>
            <select class="re-control" [(ngModel)]="form.salutation" name="salutation">
              <option value="Mr.">Mr.</option>
              <option value="Mrs.">Mrs.</option>
              <option value="Ms.">Ms.</option>
              <option value="Dr.">Dr.</option>
            </select>
          </label>
          <label class="re-field">
            <span class="re-label">First Name *</span>
            <input class="re-control" [(ngModel)]="form.firstName" name="firstName" required />
          </label>
          <label class="re-field">
            <span class="re-label">Last Name</span>
            <input class="re-control" [(ngModel)]="form.lastName" name="lastName" />
          </label>
          <label class="re-field">
            <span class="re-label">Mobile *</span>
            <input class="re-control" [(ngModel)]="form.mobile" name="mobile" required />
          </label>
          <label class="re-field">
            <span class="re-label">Email</span>
            <input class="re-control" [(ngModel)]="form.email" name="email" />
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
            <span class="re-label">PAN Number</span>
            <input class="re-control" [(ngModel)]="form.panNumber" name="panNumber" />
          </label>
          <label class="re-field">
            <span class="re-label">RERA Broker ID (if Partner)</span>
            <input class="re-control" [(ngModel)]="form.reraBrokerId" name="reraBrokerId" />
          </label>
          <label class="re-field re-field--full">
            <span class="re-label">Address</span>
            <input class="re-control" [(ngModel)]="form.address" name="address" />
          </label>
          <div class="re-field re-field--full flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="leads__btn leads__btn--ghost" (click)="modalOpen.set(false)">Cancel</button>
            <button type="submit" class="leads__btn leads__btn--solid">Save Contact</button>
          </div>
        </form>
      </app-crm-modal>
    </div>
  `,
})
export class ContactsComponent implements OnInit {
  private readonly api = inject(RealEstateApiService);
  private readonly toast = inject(ToastService);
  private readonly createFlow = inject(CreateFlowService);
  protected readonly perms = inject(PermissionService);

  protected readonly contactTypes = ['Buyer', 'Property Owner', 'Investor', 'Channel Partner'];
  protected readonly contacts = signal<ContactItem[]>([]);
  protected readonly modalOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected typeFilter = '';
  protected search = '';
  protected form = this.emptyForm();

  constructor() {
    effect(() => {
      if (this.createFlow.activeKind() === 'contact') {
        this.createFlow.clearActiveKind();
        this.openCreate();
      }
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected setType(t: string): void {
    this.typeFilter = t;
    this.load();
  }

  protected load(): void {
    this.api.getContacts(this.typeFilter, this.search).subscribe({ next: (rows) => this.contacts.set(rows) });
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.modalOpen.set(true);
  }

  protected openEdit(c: ContactItem): void {
    this.editingId.set(c.id);
    this.form = {
      contactType: c.contactType,
      salutation: c.salutation || 'Mr.',
      firstName: c.firstName,
      lastName: c.lastName,
      mobile: c.mobile,
      email: c.email,
      locality: c.locality,
      city: c.city,
      panNumber: c.panNumber,
      reraBrokerId: c.reraBrokerId,
      address: c.address,
    };
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (!this.form.firstName.trim()) return;
    const id = this.editingId();
    const req$ = id ? this.api.updateContact(id, this.form) : this.api.createContact(this.form);
    req$.subscribe({
      next: () => {
        this.toast.success(id ? 'Contact updated' : 'Contact created');
        this.modalOpen.set(false);
        this.load();
      },
      error: () => this.toast.error('Failed to save contact'),
    });
  }

  protected remove(c: ContactItem): void {
    if (!confirm(`Delete contact ${c.fullName}?`)) return;
    this.api.deleteContact(c.id).subscribe({
      next: () => {
        this.toast.success('Contact deleted');
        this.load();
      },
    });
  }

  private emptyForm() {
    return {
      contactType: 'Buyer',
      salutation: 'Mr.',
      firstName: '',
      lastName: '',
      mobile: '',
      email: '',
      locality: '',
      city: 'Pune',
      panNumber: '',
      reraBrokerId: '',
      address: '',
    };
  }
}
