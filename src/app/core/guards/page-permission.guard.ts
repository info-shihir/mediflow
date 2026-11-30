import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {PharmacyStore} from '../state/pharmacy-store';

/**
 * UX-only page gate using grants from /api/me.
 * Backend @PreAuthorize (roles + permissions) is the real authorization check.
 */
export const pagePermissionGuard: CanActivateFn = (route) => {
  const store = inject(PharmacyStore);
  const router = inject(Router);
  const page =
    (route.data['page'] as string | undefined) ??
    route.routeConfig?.path ??
    '';

  if (store.canAccessPage(page)) {
    return true;
  }
  if (store.canAccessPage('dashboard')) {
    return router.parseUrl('/dashboard');
  }
  return router.parseUrl('/login');
};
