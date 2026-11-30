import {Injectable, Injector} from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import {Router} from '@angular/router';
import {Observable, catchError, throwError} from 'rxjs';
import {PharmacyStore} from '../state/pharmacy-store';

/**
 * Credentials + optional Bearer JWT only.
 * Security decisions (authn/authz/rate-limit/session) are enforced exclusively by the backend.
 * Route guards and UI hide/show are UX hints derived from /api/me — never trust them alone.
 */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private readonly injector: Injector) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith('/api')) {
      return next.handle(req);
    }

    let headers = req.headers;
    try {
      const store = this.injector.get(PharmacyStore);
      const token = (store.jwtToken?.() ?? '').trim();
      if (token && !headers.has('Authorization')) {
        headers = headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      /* store unavailable during early bootstrap */
    }

    return next
      .handle(
        req.clone({
          headers,
          withCredentials: true,
        }),
      )
      .pipe(
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 401) {
            const isAuthBootstrap =
              req.url.includes('/api/auth/login') ||
              req.url.includes('/api/auth/csrf') ||
              req.url.includes('/api/me');
            if (!isAuthBootstrap) {
              try {
                const store = this.injector.get(PharmacyStore);
                store.clearSession();
              } catch {
                /* ignore */
              }
              try {
                void this.injector.get(Router).navigateByUrl('/login');
              } catch {
                /* ignore */
              }
            }
          }
          return throwError(() => err);
        }),
      );
  }
}
