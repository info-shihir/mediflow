import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {AdminUserView, EmployeeRecord} from '../../core/models/pharmacy.models';
import {PharmacyStore} from '../../core/state/pharmacy-store';

type FormMode = 'create' | 'edit';

@Component({
  selector: 'app-users',
  imports: [CommonModule, FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.scss'],
})
export class Users implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly users = signal<AdminUserView[]>([]);
  readonly employees = signal<EmployeeRecord[]>([]);
  readonly availableRoles = signal<string[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly formMode = signal<FormMode>('create');
  readonly editingUser = signal<AdminUserView | null>(null);

  searchTerm = '';
  formEmployeeId: number | null = null;
  formPassword = '';
  formRoles: string[] = ['PHARMACIST'];
  formEnabled = true;
  showPassword = false;

  readonly filteredUsers = computed(() => {
    const term = this.searchTerm.trim().toLowerCase();
    const list = this.users();
    if (!term) return list;
    return list.filter(
      (u) =>
        u.username.toLowerCase().includes(term) ||
        (u.employeeName ?? '').toLowerCase().includes(term) ||
        (u.employeeCode ?? '').toLowerCase().includes(term) ||
        u.roles.some((r) => r.toLowerCase().includes(term)),
    );
  });

  /** Active employees that do not already have a linked login. */
  readonly eligibleEmployees = computed(() =>
    this.employees().filter(
      (e) => e.status === 'Active' && !e.linkedUsername?.trim(),
    ),
  );

  /** Eligible employees plus the one currently linked when editing. */
  readonly editEmployeeOptions = computed(() => {
    const currentId = this.editingUser()?.employeeId ?? null;
    const options = [...this.eligibleEmployees()];
    if (currentId != null && !options.some((e) => e.id === currentId)) {
      const current = this.employees().find((e) => e.id === currentId);
      if (current) options.unshift(current);
    }
    return options;
  });

  readonly selectedEmployee = computed(() => {
    const id = this.formEmployeeId;
    if (id == null) return null;
    return this.employees().find((e) => e.id === id) ?? null;
  });

  readonly derivedUsername = computed(() => {
    const emp = this.selectedEmployee();
    if (!emp) return '';
    const email = emp.email?.trim().toLowerCase() ?? '';
    if (email && /^[A-Za-z0-9._@+-]+$/.test(email) && email.length >= 3) {
      return email;
    }
    return emp.employeeCode.trim().toLowerCase().replace(/\s+/g, '_');
  });

  ngOnInit() {
    this.reloadUsers();
    this.reloadEmployees();
    this.api.getRoles().subscribe((roles) => {
      const names = roles.map((r) => r.name).sort();
      this.availableRoles.set(names);
      if (names.length && this.formRoles.every((r) => !names.includes(r))) {
        this.formRoles = [names[0]];
      }
    });
  }

  toggleFormRole(role: string, checked: boolean) {
    if (checked) {
      if (!this.formRoles.includes(role)) {
        this.formRoles = [...this.formRoles, role];
      }
      return;
    }
    this.formRoles = this.formRoles.filter((r) => r !== role);
  }

  isFormRoleSelected(role: string): boolean {
    return this.formRoles.includes(role);
  }

  reloadUsers() {
    this.loading.set(true);
    this.api.getUsers().subscribe({
      next: (list) => {
        this.users.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  reloadEmployees() {
    this.api.getEmployees().subscribe((list) => this.employees.set(list));
  }

  openCreate() {
    this.reloadEmployees();
    this.formMode.set('create');
    this.editingUser.set(null);
    this.formEmployeeId = null;
    this.formPassword = '';
    this.formRoles = [this.availableRoles()[0] ?? 'PHARMACIST'];
    this.formEnabled = true;
    this.showPassword = false;
    this.formOpen.set(true);
  }

  openEdit(user: AdminUserView) {
    if (user.username === this.store.authUsername()) {
      this.store.showToast('Not allowed', 'You cannot edit your own account here.', 'warn');
      return;
    }
    this.reloadEmployees();
    this.formMode.set('edit');
    this.editingUser.set(user);
    this.formEmployeeId = user.employeeId ?? null;
    this.formPassword = '';
    this.formRoles =
      user.roles.length > 0
        ? [...user.roles]
        : [this.availableRoles()[0] ?? ''].filter(Boolean);
    this.formEnabled = user.enabled;
    this.showPassword = false;
    this.formOpen.set(true);
  }

  closeForm() {
    this.formOpen.set(false);
    this.editingUser.set(null);
    this.formEmployeeId = null;
    this.formPassword = '';
    this.showPassword = false;
  }

  save() {
    if (this.formMode() === 'create') {
      this.createUser();
    } else {
      this.saveEdit();
    }
  }

  private createUser() {
    if (this.formEmployeeId == null) {
      this.store.showToast('Validation', 'Select an employee first.', 'warn');
      return;
    }
    if (this.formPassword.length < 12) {
      this.store.showToast('Validation', 'Password must be at least 12 characters.', 'warn');
      return;
    }
    if (!this.formRoles.length) {
      this.store.showToast('Validation', 'Select at least one role.', 'warn');
      return;
    }

    this.saving.set(true);
    this.api
      .createUser({
        employeeId: this.formEmployeeId,
        password: this.formPassword,
        roles: [...this.formRoles],
      })
      .subscribe({
        next: (user) => {
          this.store.showToast(
            'User created',
            `${user.username} (${user.roles.join(', ')})`,
            'success',
          );
          this.saving.set(false);
          this.closeForm();
          this.reloadUsers();
          this.reloadEmployees();
        },
        error: (err: Error) => {
          this.store.showToast('Create failed', err.message || 'Could not create user', 'error');
          this.saving.set(false);
        },
      });
  }

  private saveEdit() {
    const user = this.editingUser();
    if (!user) return;

    if (this.formEmployeeId == null) {
      this.store.showToast('Validation', 'Employee is required.', 'warn');
      return;
    }
    if (!this.formRoles.length) {
      this.store.showToast('Validation', 'Select at least one role.', 'warn');
      return;
    }
    if (this.formPassword && this.formPassword.length < 12) {
      this.store.showToast('Validation', 'New password must be at least 12 characters.', 'warn');
      return;
    }

    this.saving.set(true);
    this.api
      .updateUser(user.id, {
        employeeId: this.formEmployeeId,
        roles: [...this.formRoles],
        enabled: this.formEnabled,
        password: this.formPassword.trim() || undefined,
      })
      .subscribe({
        next: (updated) => {
          this.users.update((list) =>
            list.map((u) => (u.id === updated.id ? updated : u)),
          );
          this.store.showToast('User updated', `${updated.username} saved.`, 'success');
          this.saving.set(false);
          this.closeForm();
          this.reloadEmployees();
        },
        error: (err: Error) => {
          this.store.showToast('Update failed', err.message || 'Could not update user', 'error');
          this.saving.set(false);
        },
      });
  }

  toggleEnabled(user: AdminUserView) {
    if (user.username === this.store.authUsername()) {
      this.store.showToast('Not allowed', 'You cannot change your own enabled status.', 'warn');
      return;
    }
    this.api.setUserEnabled(user.id, !user.enabled).subscribe({
      next: (updated) => {
        this.users.update((list) =>
          list.map((u) => (u.id === updated.id ? updated : u)),
        );
        this.store.showToast(
          'User updated',
          `${updated.username} is now ${updated.enabled ? 'enabled' : 'disabled'}.`,
          'success',
        );
      },
      error: (err: Error) => {
        this.store.showToast('Update failed', err.message, 'error');
      },
    });
  }
}
