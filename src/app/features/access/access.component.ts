import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {AdminUserView, UserRole} from '../../core/models/pharmacy.models';
import {MatIconModule} from '@angular/material/icon';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PharmacyStore} from '../../core/state/pharmacy-store';

@Component({
  selector: 'app-access',
  imports: [CommonModule, MatIconModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './access.component.html',
  styleUrls: ['./access.component.scss'],
})
export class Access implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly users = signal<AdminUserView[]>([]);
  readonly availableRoles = signal<string[]>([]);
  readonly usersLoading = signal(false);
  readonly creating = signal(false);

  newUsername = '';
  newPassword = '';
  selectedRole = 'PHARMACIST';
  showPassword = false;

  readonly capabilities = [
    {name: 'Dashboard', key: 'dashboard'},
    {name: 'Sale', key: 'sale'},
    {name: 'Inventory', key: 'inventory'},
    {name: 'Prescription', key: 'prescription'},
    {name: 'Purchase', key: 'purchase'},
    {name: 'Reorder', key: 'reorder'},
    {name: 'Return', key: 'return'},
    {name: 'Branch', key: 'branch'},
    {name: 'Audit', key: 'audit'},
    {name: 'Settings', key: 'settings'},
    {name: 'Reports', key: 'reports'},
  ];

  readonly allRoles: UserRole[] = [
    'Admin',
    'Pharmacist',
    'Cashier',
    'Inventory',
    'BranchManager',
  ];

  private readonly capabilityPrefixes: Record<string, string[]> = {
    dashboard: [],
    sale: ['sale:'],
    inventory: ['batch:'],
    prescription: ['prescription:'],
    purchase: ['purchase:'],
    reorder: ['purchase:', 'batch:'],
    return: ['return:'],
    branch: ['transfer:'],
    audit: ['ops_audit:', 'audit:'],
    settings: ['user:', 'role:'],
    reports: ['sale:', 'batch:', 'ops_audit:'],
  };

  ngOnInit() {
    this.reloadUsers();
    this.api.getRoles().subscribe((roles) => {
      const names = roles.map((r) => r.name).sort();
      this.availableRoles.set(names);
      if (names.length && !names.includes(this.selectedRole)) {
        this.selectedRole = names[0];
      }
    });
  }

  canManageUsers(): boolean {
    const perms = this.store.authPermissions();
    return (
      this.store.authRoles().includes('ADMIN') ||
      perms.includes('user:create') ||
      perms.includes('user:read')
    );
  }

  reloadUsers() {
    if (!this.canManageUsers()) return;
    this.usersLoading.set(true);
    this.api.getUsers().subscribe({
      next: (list) => {
        this.users.set(list);
        this.usersLoading.set(false);
      },
      error: () => this.usersLoading.set(false),
    });
  }

  createUser() {
    // Legacy Access page — user creation now requires an employee and lives on /users.
    this.store.showToast(
      'Use Users page',
      'Create logins from Employee setup via Users. This page is redirected.',
      'warn',
    );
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

  isAllowed(role: UserRole, key: string): boolean {
    const backendPermissions = this.store.authPermissions();
    if (backendPermissions && backendPermissions.length > 0) {
      if (this.store.authRoles().includes('ADMIN')) return true;
      const prefixes = this.capabilityPrefixes[key] ?? [`${key}:`];
      if (prefixes.length === 0) return true;
      return prefixes.some((prefix) =>
        backendPermissions.some((p) => p.startsWith(prefix) || p === key),
      );
    }
    const roleMap: Record<UserRole, string[]> = {
      Admin: [
        'dashboard',
        'sale',
        'inventory',
        'prescription',
        'purchase',
        'reorder',
        'return',
        'branch',
        'audit',
        'settings',
      ],
      Pharmacist: ['dashboard', 'sale', 'inventory', 'prescription', 'return', 'reports'],
      Cashier: ['dashboard', 'sale', 'return'],
      Inventory: ['dashboard', 'inventory', 'purchase', 'reorder', 'branch', 'reports'],
      BranchManager: [
        'dashboard',
        'sale',
        'inventory',
        'purchase',
        'reorder',
        'return',
        'branch',
        'reports',
      ],
    };
    return roleMap[role]?.includes(key) || false;
  }

  onRoleChange(e: Event) {
    const val = (e.target as HTMLSelectElement).value as UserRole;
    this.store.setRole(val);
  }
}
