// Where to send the buyer after sign-in (US-1.4). Pure functions.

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
  if (back === '/' || back.startsWith('/login')) return '/login';
  return `/login?return_to=${encodeURIComponent(back)}`;
}

/** Codes the backend puts in /login?error= (US-1.1 edge cases). */
export const LOGIN_ERRORS: Record<string, string> = {
  try_again: 'Your sign-in took too long or was started in another tab. Please try again.',
  oauth_failed: "We couldn't sign you in with Google. Please try again.",
  account_suspended: 'This account is suspended. Contact support if you think this is a mistake.',
};

/** The message for an error code, or null for no or unknown code. */
export function loginErrorMessage(code: string | null): string | null {
  if (!code || !Object.hasOwn(LOGIN_ERRORS, code)) return null;
  return LOGIN_ERRORS[code];
}
