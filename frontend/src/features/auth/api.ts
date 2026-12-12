// The /api/auth calls (api-contracts.md, US-1.1–1.3).

import { API_BASE, ApiError, apiRequest } from '@/shared/api/client';
import type { User } from '@/shared/session/session';
import { safeReturnPath } from './returnPath';

/** The signed-in user, or null when there is no valid session. */
export async function fetchMe(signal?: AbortSignal): Promise<User | null> {
  try {
    const body = await apiRequest<{ user: User }>('/auth/me', { signal });
    return body.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/** Ends the session on the server. Never retried automatically (§7). */
export async function logout(): Promise<void> {
  await apiRequest<void>('/auth/logout', { method: 'POST' });
}

/** The URL that starts Google sign-in and comes back to `returnTo`. */
export function googleSignInUrl(returnTo: string): string {
  return `${API_BASE}/auth/google?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}
