import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {EmployeeRecord, EmployeeSaveRequest} from '../../core/models/pharmacy.models';
import {PharmacyStore} from '../../core/state/pharmacy-store';

@Component({
  selector: 'app-employees',
  imports: [CommonModule, FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './employees.component.html',
  styleUrls: ['./employees.component.scss'],
})
export class Employees implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly employees = signal<EmployeeRecord[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editingId = signal<number | null>(null);

  readonly branches = signal<string[]>([]);
  readonly designations = [
    'Pharmacist',
    'Assistant Pharmacist',
    'Cashier',
    'Inventory Officer',
    'Branch Manager',
    'Supervisor',
  ];
  readonly departments = ['Dispensing', 'Front Desk', 'Inventory', 'Operations', 'Administration'];
  readonly statuses = ['Active', 'Inactive', 'On Leave'];

  searchTerm = '';
  form: EmployeeSaveRequest = this.emptyForm();

  ngOnInit() {
    this.reload();
    this.api.getBranches('', 'Active').subscribe({
      next: (rows) => {
        const names = rows.map((b) => b.name);
        this.branches.set(names);
        if (names.length && !this.form.branch) {
          this.form.branch = names[0];
        }
      },
    });
  }

  reload() {
    this.loading.set(true);
    this.api.getEmployees(this.searchTerm.trim()).subscribe({
      next: (list) => {
        this.employees.set(list);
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

  openEdit(emp: EmployeeRecord) {
    this.editingId.set(emp.id);
    this.form = {
      id: emp.id,
      fullName: emp.fullName,
      email: emp.email ?? '',
      phone: emp.phone ?? '',
      designation: emp.designation,
      department: emp.department ?? '',
      branch: emp.branch,
      joinDate: emp.joinDate ?? null,
      status: emp.status,
      linkedUsername: emp.linkedUsername ?? '',
      notes: emp.notes ?? '',
    };
    this.formOpen.set(true);
  }

  closeForm() {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  save() {
    const payload = this.normalizeForm();
    if (!payload.fullName) {
      this.store.showToast('Validation', 'Full name is required.', 'warn');
      return;
    }
    if (!payload.designation) {
      this.store.showToast('Validation', 'Designation is required.', 'warn');
      return;
    }
    if (!payload.branch) {
      this.store.showToast('Validation', 'Branch is required.', 'warn');
      return;
    }

    this.saving.set(true);
    const req$ = payload.id
      ? this.api.updateEmployee(payload)
      : this.api.createEmployee(payload);

    req$.subscribe({
      next: (saved) => {
        this.store.showToast(
          payload.id ? 'Employee updated' : 'Employee created',
          `${saved.fullName} (${saved.employeeCode})`,
          'success',
        );
        this.saving.set(false);
        this.closeForm();
        this.reload();
      },
      error: (err: Error) => {
        this.store.showToast('Save failed', err.message || 'Could not save employee', 'error');
        this.saving.set(false);
      },
    });
  }

  private normalizeForm(): EmployeeSaveRequest {
    return {
      id: this.editingId() ?? undefined,
      fullName: this.form.fullName.trim(),
      email: this.form.email?.trim() || undefined,
      phone: this.form.phone?.trim() || undefined,
      designation: this.form.designation.trim(),
      department: this.form.department?.trim() || undefined,
      branch: this.form.branch.trim(),
      joinDate: this.form.joinDate || null,
      status: this.form.status || 'Active',
      linkedUsername: this.form.linkedUsername?.trim().toLowerCase() || undefined,
      notes: this.form.notes?.trim() || undefined,
    };
  }

  remove(emp: EmployeeRecord) {
    if (!confirm(`Deactivate employee ${emp.fullName}?`)) return;
    this.api.deleteEmployee(emp.id).subscribe({
      next: () => {
        this.store.showToast('Employee removed', `${emp.fullName} deactivated.`, 'success');
        this.reload();
      },
      error: (err: Error) => {
        this.store.showToast('Delete failed', err.message, 'error');
      },
    });
  }

  private emptyForm(): EmployeeSaveRequest {
    return {
      fullName: '',
      email: '',
      phone: '',
      designation: 'Pharmacist',
      department: 'Dispensing',
      branch: this.branches()[0] ?? '',
      joinDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      linkedUsername: '',
      notes: '',
    };
  }
}
