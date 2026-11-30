import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {PharmacyStore} from '../state/pharmacy-store';

/**
 * UX-only gate: hides routes when local state says logged out.
 * Real authentication is the backend SESSION cookie / JWT + /api/** authenticated filter.
 */
export const authGuard: CanActivateFn = () => {
  const store = inject(PharmacyStore);
  const router = inject(Router);
  if (store.isAuthenticated()) {
    return true;
  }
  return router.parseUrl('/login');
};
