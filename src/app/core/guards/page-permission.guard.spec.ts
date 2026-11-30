import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {ActivatedRouteSnapshot, provideRouter, Router} from '@angular/router';
import {pagePermissionGuard} from './page-permission.guard';
import {PharmacyStore} from '../state/pharmacy-store';

describe('pagePermissionGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([]), PharmacyStore],
    });
  });

  function routeWithPage(page: string): ActivatedRouteSnapshot {
    return {data: {page}, routeConfig: {path: page}} as unknown as ActivatedRouteSnapshot;
  }

  it('allows access when the user has page permission', () => {
    const store = TestBed.inject(PharmacyStore);
    store.applySession({
      username: 'cashier',
      roles: ['CASHIER'],
      permissions: ['sale:read', 'sale:create'],
    });

    const result = TestBed.runInInjectionContext(() =>
      pagePermissionGuard(routeWithPage('pos'), {} as never),
    );
    expect(result).toBe(true);
  });

  it('redirects to dashboard when page is denied but dashboard is allowed', () => {
    const store = TestBed.inject(PharmacyStore);
    const router = TestBed.inject(Router);
    store.applySession({
      username: 'cashier',
      roles: ['CASHIER'],
      permissions: ['sale:read', 'sale:create'],
    });

    const result = TestBed.runInInjectionContext(() =>
      pagePermissionGuard(routeWithPage('users'), {} as never),
    );
    expect(result).toEqual(router.parseUrl('/dashboard'));
  });
});
