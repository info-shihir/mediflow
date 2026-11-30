import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideRouter, Router} from '@angular/router';
import {authGuard} from './auth.guard';
import {PharmacyStore} from '../state/pharmacy-store';

describe('authGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([]), PharmacyStore],
    });
  });

  it('allows authenticated users', () => {
    const store = TestBed.inject(PharmacyStore);
    store.applySession({username: 'a', roles: ['CASHIER'], permissions: ['sale:read']});

    const result = TestBed.runInInjectionContext(() => authGuard({} as never, {} as never));
    expect(result).toBe(true);
  });

  it('redirects anonymous users to login', () => {
    const router = TestBed.inject(Router);
    const result = TestBed.runInInjectionContext(() => authGuard({} as never, {} as never));
    expect(result).toEqual(router.parseUrl('/login'));
  });
});
