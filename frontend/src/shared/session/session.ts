// Who is signed in, as the shared layout sees it.
//
// The header and the account layout live in shared/ and need the signed-in
// user, but shared/ never imports a feature (project-structure.md §3). So
// shared/ declares this small interface and features/auth provides it.

import { createContext, useContext } from 'react';

/** The user as `GET /api/auth/me` returns it (api-contracts.md). */
export interface User {
  id: string;
  email: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  language: string;
  createdAt: string;
}

/** Typed auth state: there is no "signed in but no user" or "loading and signed in". */
export type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: User };

export interface Session {
  state: AuthState;
  /** Sends the browser to Google sign-in, coming back to `returnTo` (default: this page). */
  signIn: (returnTo?: string) => void;
  /** Ends the session on the server and in every tab, then goes home. */
  signOut: () => Promise<void>;
  /** Replaces the signed-in user after a saved profile change, so the header updates at once. */
  updateUser: (user: User) => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside the auth provider');
  return session;
}

/** The name to show: username, then full name, then the part of the email before the @. */
export function displayName(user: User): string {
  return user.username || user.fullName || user.email.split('@')[0];
}

/** Session-scoped storage keys shared with checkout cleanup on sign-out. */
export const CHECKOUT_IDEMPOTENCY_STORAGE_KEY = 'eneba_checkout_key_v1';
export const PENDING_ORDER_STORAGE_KEY = 'eneba_checkout_order_v1';

/** Clears checkout idempotency and pending-order keys when a session ends. */
export function clearCheckoutSessionStorage(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
}

/** One or two capital letters for the avatar circle. */
export function initials(user: User): string {
  const source = user.fullName?.trim() || user.username || user.email;
  const words = source.split(/[\s._@-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}
