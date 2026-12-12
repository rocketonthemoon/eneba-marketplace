// Where to send the buyer after sign-in (US-1.4). Pure functions.

import type { MessageKey } from '@/shared/i18n/en';

/**
 * Keeps only a same-site path, like the backend's safeReturnPath: it must
 * start with one "/", not "//" or "/\", and hold no control characters or
 * backslashes. Anything else becomes "/".
 */
export function safeReturnPath(path: string | null | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return '/';
  for (const ch of path) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f || ch === '\\') return '/';
  }
  return path;
}

/** The login page that comes back to `from` after sign-in. */
export function loginPath(from: string): string {
  const back = safeReturnPath(from);
  // Coming back to the home page or the login page itself needs no return_to.
  const inApp = back.replace(/^\/(en|lt)(?=\/|\?|#|$)/, '') || '/';
  if (inApp === '/' || inApp.startsWith('/login')) return '/login';
  return `/login?return_to=${encodeURIComponent(back)}`;
}

/** Codes the backend puts in /login?error= (US-1.1 edge cases), and the message key for each. */
export const LOGIN_ERRORS = {
  try_again: 'login.error.try_again',
  oauth_failed: 'login.error.oauth_failed',
  account_suspended: 'login.error.account_suspended',
} as const satisfies Record<string, MessageKey>;

/** The message key for an error code, or null for no or unknown code. */
export function loginErrorKey(code: string | null): MessageKey | null {
  if (!code || !Object.hasOwn(LOGIN_ERRORS, code)) return null;
  return LOGIN_ERRORS[code as keyof typeof LOGIN_ERRORS];
}
