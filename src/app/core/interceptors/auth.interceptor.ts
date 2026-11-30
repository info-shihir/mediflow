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
import {readStoredJwt} from '../services/auth-session.storage';

/**
 * Credentials + optional Bearer JWT only.
 * Security decisions stay on the backend; this only forwards cookies/token.
 *
 * Note: withFetch() often turns `/api/...` into absolute URLs — match on pathname.
 */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private readonly injector: Injector) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!isApiRequest(req.url)) {
      return next.handle(req);
    }

    let headers = req.headers;
    const token = resolveJwt(this.injector);
    if (token && !headers.has('Authorization')) {
      headers = headers.set('Authorization', `Bearer ${token}`);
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
          if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthBootstrap(req.url)) {
            try {
              this.injector.get(PharmacyStore).clearSession();
            } catch {
              /* ignore */
            }
            try {
              void this.injector.get(Router).navigateByUrl('/login');
            } catch {
              /* ignore */
            }
          }
          return throwError(() => err);
        }),
      );
  }
}

function resolveJwt(injector: Injector): string {
  try {
    const fromStore = (injector.get(PharmacyStore).jwtToken() ?? '').trim();
    if (fromStore) return fromStore;
  } catch {
    /* store unavailable during early bootstrap */
  }
  return readStoredJwt().trim();
}

function apiPath(url: string): string {
  try {
    if (/^https?:\/\//i.test(url)) {
      return new URL(url).pathname;
    }
  } catch {
    /* fall through */
  }
  const q = url.indexOf('?');
  return q >= 0 ? url.slice(0, q) : url;
}

function isApiRequest(url: string): boolean {
  const path = apiPath(url);
  return path === '/api' || path.startsWith('/api/');
}

function isAuthBootstrap(url: string): boolean {
  const path = apiPath(url);
  return (
    path === '/api/auth/login' ||
    path === '/api/auth/csrf' ||
    path === '/api/me'
  );
}
