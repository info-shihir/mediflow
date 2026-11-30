import {Routes} from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then((m) => m.Login),
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.Dashboard),
  },
  {
    path: 'pos',
    loadComponent: () => import('./features/pos/pos.component').then((m) => m.Pos),
  },
  {
    path: 'inventory',
    loadComponent: () =>
      import('./features/inventory/inventory.component').then((m) => m.Inventory),
  },
  {
    path: 'prescriptions',
    loadComponent: () =>
      import('./features/prescriptions/prescriptions.component').then(
        (m) => m.Prescriptions,
      ),
  },
  {
    path: 'purchases',
    loadComponent: () =>
      import('./features/purchases/purchases.component').then((m) => m.Purchases),
  },
  {
    path: 'reorder',
    loadComponent: () =>
      import('./features/reorder/reorder.component').then((m) => m.Reorder),
  },
  {
    path: 'returns',
    loadComponent: () =>
      import('./features/returns/returns.component').then((m) => m.Returns),
  },
  {
    path: 'copilot',
    loadComponent: () =>
      import('./features/copilot/copilot.component').then((m) => m.Copilot),
  },
  {
    path: 'branches',
    loadComponent: () =>
      import('./features/branches/branches.component').then((m) => m.Branches),
  },
  {
    path: 'audit',
    loadComponent: () =>
      import('./features/audit/audit.component').then((m) => m.Audit),
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./features/users/users.component').then((m) => m.Users),
  },
  {
    path: 'roles',
    loadComponent: () =>
      import('./features/roles/roles.component').then((m) => m.Roles),
  },
  {
    path: 'employees',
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
    loadComponent: () =>
      import('./features/reports/reports.component').then((m) => m.Reports),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./features/settings/settings.component').then((m) => m.Settings),
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.Profile),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
