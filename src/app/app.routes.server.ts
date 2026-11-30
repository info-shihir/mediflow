import {RenderMode, ServerRoute} from '@angular/ssr';

/**
 * Server-side rendering routes for MediFlow.
 *
 * All protected routes use Client render mode (CSR) because:
 *   - Every page requires authentication (session cookie + CSRF token).
 *   - The SSR server has NO cookies, so it cannot restore a session.
 *   - Pre-rendering protected routes causes the server to render the login
 *     page, which the browser briefly shows before hydration replaces it —
 *     the "login page flash on reload" bug.
 *
 * With RenderMode.Client the SSR engine serves a bare index.html shell;
 * the browser bootstraps Angular, the APP_INITIALIZER restores the session,
 * the auth guard passes, and the correct page renders without any flash.
 *
 * The public login route could use Server render mode (no auth required),
 * but keeping it on Client is simpler and avoids any server/hydration mismatch.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
