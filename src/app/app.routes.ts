import {Routes} from '@angular/router';
import {authGuard} from './core/guards/auth.guard';
import {pagePermissionGuard} from './core/guards/page-permission.guard';

const secured = [authGuard, pagePermissionGuard];

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then((m) => m.Login),
  },
  {
    path: 'dashboard',
    canActivate: secured,
    data: {page: 'dashboard'},
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.Dashboard),
  },
  {
    path: 'pos',
    canActivate: secured,
    data: {page: 'pos'},
    loadComponent: () => import('./features/pos/pos.component').then((m) => m.Pos),
  },
  {
    path: 'sales-history',
    canActivate: secured,
    data: {page: 'sales-history'},
    loadComponent: () =>
      import('./features/sales-history/sales-history.component').then(
        (m) => m.SalesHistory,
      ),
  },
  {
    path: 'customers',
    canActivate: secured,
    data: {page: 'customers'},
    loadComponent: () =>
      import('./features/customers/customers.component').then((m) => m.Customers),
  },
  {
    path: 'inventory',
    canActivate: secured,
    data: {page: 'inventory'},
    loadComponent: () =>
      import('./features/inventory/inventory.component').then((m) => m.Inventory),
  },
  {
    path: 'prescriptions',
    canActivate: secured,
    data: {page: 'prescriptions'},
    loadComponent: () =>
      import('./features/prescriptions/prescriptions.component').then(
        (m) => m.Prescriptions,
      ),
  },
  {
    path: 'purchases',
    canActivate: secured,
    data: {page: 'purchases'},
    loadComponent: () =>
      import('./features/purchases/purchases.component').then((m) => m.Purchases),
  },
  {
    path: 'reorder',
    canActivate: secured,
    data: {page: 'reorder'},
    loadComponent: () =>
      import('./features/reorder/reorder.component').then((m) => m.Reorder),
  },
  {
    path: 'returns',
    canActivate: secured,
    data: {page: 'returns'},
    loadComponent: () =>
      import('./features/returns/returns.component').then((m) => m.Returns),
  },
  {
    path: 'copilot',
    canActivate: secured,
    data: {page: 'copilot'},
    loadComponent: () =>
      import('./features/copilot/copilot.component').then((m) => m.Copilot),
  },
  {
    path: 'branches',
    canActivate: secured,
    data: {page: 'branches'},
    loadComponent: () =>
      import('./features/branches/branches.component').then((m) => m.Branches),
  },
  {
    path: 'audit',
    canActivate: secured,
    data: {page: 'audit'},
    loadComponent: () =>
      import('./features/audit/audit.component').then((m) => m.Audit),
  },
  {
    path: 'users',
    canActivate: secured,
    data: {page: 'users'},
    loadComponent: () =>
      import('./features/users/users.component').then((m) => m.Users),
  },
  {
    path: 'roles',
    canActivate: secured,
    data: {page: 'roles'},
    loadComponent: () =>
      import('./features/roles/roles.component').then((m) => m.Roles),
  },
  {
    path: 'employees',
    canActivate: secured,
    data: {page: 'employees'},
    loadComponent: () =>
      import('./features/employees/employees.component').then((m) => m.Employees),
  },
  {
    path: 'access',
    redirectTo: 'users',
    pathMatch: 'full',
  },
  {
    path: 'reports',
    canActivate: secured,
    data: {page: 'reports'},
    loadComponent: () =>
      import('./features/reports/reports.component').then((m) => m.Reports),
  },
  {
    path: 'settings',
    pathMatch: 'full',
    redirectTo: 'settings/pharmacy',
  },
  {
    path: 'settings/pharmacy',
    canActivate: secured,
    data: {page: 'pharmacy-setting'},
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.Settings),
  },
  {
    path: 'settings/lookup',
    canActivate: secured,
    data: {page: 'lookup-setting'},
    loadComponent: () =>
      import('./features/settings/lookup-settings.component').then((m) => m.LookupSettings),
  },
  {
    path: 'settings/branch',
    canActivate: secured,
    data: {page: 'branch-setting'},
    loadComponent: () =>
      import('./features/settings/branch-setup.component').then((m) => m.BranchSetup),
  },
  {
    path: 'profile',
    canActivate: secured,
    data: {page: 'profile'},
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.Profile),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
