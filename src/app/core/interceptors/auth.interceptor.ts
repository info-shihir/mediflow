import { Injectable, inject } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PharmacyStore } from '../state/pharmacy-store';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private store = inject(PharmacyStore);

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith('/api')) {
      return next.handle(req);
    }

    const token = this.store.jwtToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return next.handle(
      req.clone({
        setHeaders: headers,
        withCredentials: true,
      }),
    );
  }
}
