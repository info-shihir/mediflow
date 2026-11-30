import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {map} from 'rxjs/operators';
import {PharmacyStore} from '../state/pharmacy-store';

/**
 * UX-only gate. If in-memory auth was cleared by reload, wait for /api/me restore.
 * Real authentication is still the backend SESSION cookie / JWT.
 */
export const authGuard: CanActivateFn = () => {
  const store = inject(PharmacyStore);
  const router = inject(Router);
  if (store.isAuthenticated()) {
    return true;
  }
  return store.restoreSession().pipe(
    map((ok) => (ok ? true : router.parseUrl('/login'))),
  );
};
