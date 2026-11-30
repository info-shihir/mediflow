import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import {
  provideHttpClient,
  withFetch,
  withInterceptorsFromDi,
  withXsrfConfiguration,
  HTTP_INTERCEPTORS,
} from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { PharmacyStore } from './core/state/pharmacy-store';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptorsFromDi(),
      withXsrfConfiguration({
        cookieName: 'XSRF-TOKEN',
        headerName: 'X-XSRF-TOKEN',
      }),
    ),
    { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
    provideAppInitializer(() => {
      const store = inject(PharmacyStore);
      // Restore Spring SESSION cookie + JWT before route guards run.
      // Interceptor must attach credentials even when withFetch() absolutizes /api URLs.
      return firstValueFrom(
        store.restoreSession().pipe(
          tap((ok) => {
            if (!ok) return;
            store.loadLiveProfile();
            store.loadInitialData();
          }),
        ),
      ).catch(() => false);
    }),
  ],
};
