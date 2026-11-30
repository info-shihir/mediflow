/**
 * Optional client cache of the JWT issued by the backend.
 * Not a security boundary — the HttpOnly SESSION cookie is primary;
 * JWT is only forwarded as Authorization and re-validated server-side.
 */
const JWT_KEY = 'mediflow.jwt';

export function readStoredJwt(): string {
  try {
    if (typeof sessionStorage === 'undefined') return '';
    return sessionStorage.getItem(JWT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeStoredJwt(token: string | null | undefined) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const value = (token ?? '').trim();
    if (value) sessionStorage.setItem(JWT_KEY, value);
    else sessionStorage.removeItem(JWT_KEY);
  } catch {
    /* private mode / blocked storage */
  }
}

export function clearStoredJwt() {
  writeStoredJwt('');
}
