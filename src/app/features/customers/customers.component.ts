import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {CustomerRecord, CustomerSaveRequest} from '../../core/models/pharmacy.models';
import {PharmacyStore} from '../../core/state/pharmacy-store';

@Component({
  selector: 'app-customers',
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customers.component.html',
  styleUrls: ['./customers.component.scss'],
})
export class Customers implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly customers = signal<CustomerRecord[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly statuses = ['Active', 'Inactive'];

  searchTerm = '';
  form: CustomerSaveRequest = this.emptyForm();

  ngOnInit() {
    this.reload();
  }

  reload() {
    this.loading.set(true);
    this.api.getCustomers(this.searchTerm.trim(), '').subscribe({
      next: (list) => {
        this.customers.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCreate() {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.formOpen.set(true);
  }

  openEdit(c: CustomerRecord) {
    this.editingId.set(c.id);
    this.form = {
      id: c.id,
      fullName: c.fullName,
      phone: c.phone ?? '',
      email: c.email ?? '',
      address: c.address ?? '',
      status: c.status,
      notes: c.notes ?? '',
    };
    this.formOpen.set(true);
  }

  closeForm() {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  save() {
    if (!this.form.fullName.trim()) {
      this.store.showToast('Name required', 'Enter the customer full name.', 'warn');
      return;
    }
    this.saving.set(true);
    const req: CustomerSaveRequest = {
      ...this.form,
      fullName: this.form.fullName.trim(),
      phone: this.form.phone?.trim() || undefined,
      email: this.form.email?.trim() || undefined,
      address: this.form.address?.trim() || undefined,
      notes: this.form.notes?.trim() || undefined,
    };
    const request$ = this.editingId()
      ? this.api.updateCustomer({...req, id: this.editingId()!})
      : this.api.createCustomer(req);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.closeForm();
        this.reload();
        this.store.showToast(
          this.editingId() ? 'Customer updated' : 'Customer created',
          req.fullName,
          'success',
        );
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.store.showToast('Save failed', err.message, 'error');
      },
    });
  }

  remove(c: CustomerRecord) {
    if (!confirm(`Deactivate customer ${c.fullName}?`)) return;
    this.api.deleteCustomer(c.id).subscribe({
      next: () => {
        this.reload();
        this.store.showToast('Customer deactivated', c.fullName, 'success');
      },
      error: (err: Error) => this.store.showToast('Delete failed', err.message, 'error'),
    });
  }

  private emptyForm(): CustomerSaveRequest {
    return {
      fullName: '',
      phone: '',
      email: '',
      address: '',
      status: 'Active',
      notes: '',
    };
  }
}
