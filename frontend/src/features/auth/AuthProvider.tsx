import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { ApiError, setUnauthorizedHandler } from '@/shared/api/client';
import type { MessageKey } from '@/shared/i18n/en';
import { useI18n } from '@/shared/i18n/i18n';
import { clearCheckoutSessionStorage, SessionContext, type AuthState, type Session, type User } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { fetchMe, googleSignInUrl, logout } from './api';
import { isAuthMessage, openAuthChannel, type AuthMessage } from './channel';
import { loginPath } from './returnPath';

/** The toast when the session ends on its own (edge cases 1.3, 1.4): a dictionary key. */
export const SESSION_EXPIRED = 'auth.sessionExpired' satisfies MessageKey;

function currentPath(): string {
  return window.location.pathname + window.location.search;
}

/**
 * Knows who is signed in (US-1.3) and reacts to a lost session
 * (api-conventions.md §6, edge cases 1.3 and 1.4).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const stateRef = useRef(state);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { t } = useI18n();

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // The session is gone (expired, or signed out elsewhere): signed-out UI,
  // and off to /login so the buyer can sign in again and come back here.
  const endSession = useCallback(
    (message: AuthMessage, tellOtherTabs: boolean) => {
      if (stateRef.current.status !== 'signedIn') return; // never signed in: no toast, no redirect
      stateRef.current = { status: 'signedOut' };
      setState(stateRef.current);
      clearCheckoutSessionStorage();
      if (tellOtherTabs) channelRef.current?.postMessage(message);
      if (message.type === 'expired') showToast(t(SESSION_EXPIRED));
      navigate(loginPath(currentPath()), { replace: true });
    },
    [navigate, showToast, t],
  );

  // Load the user once (US-1.3). A 401 here means "not signed in", quietly.
  useEffect(() => {
    const controller = new AbortController();
    fetchMe(controller.signal)
      .then((user) => setState(user ? { status: 'signedIn', user } : { status: 'signedOut' }))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'signedOut' });
        if (!(err instanceof ApiError) && !controller.signal.aborted) console.error(err);
      });
    return () => controller.abort();
  }, []);

  // Coming back to the tab: check the session is still there (edge case 1.4).
  // A 401 goes through the handler below, like any other call.
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState !== 'visible' || stateRef.current.status !== 'signedIn') return;
      fetchMe()
        .then((user) => {
          if (user && stateRef.current.status === 'signedIn') setState({ status: 'signedIn', user });
        })
        .catch(() => {}); // an outage is the cold-start banner's job, not a sign-out
    };
    document.addEventListener('visibilitychange', recheck);
    return () => document.removeEventListener('visibilitychange', recheck);
  }, []);

  // Any 401 from any call while signed in.
  useEffect(() => {
    setUnauthorizedHandler(() => endSession({ type: 'expired' }, true));
    return () => setUnauthorizedHandler(null);
  }, [endSession]);

  // Other tabs.
  useEffect(() => {
    const channel = openAuthChannel();
    channelRef.current = channel;
    if (!channel) return;
    channel.onmessage = (event: MessageEvent) => {
      if (isAuthMessage(event.data)) endSession(event.data, false);
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [endSession]);

  const signIn = useCallback((returnTo?: string) => {
    window.location.assign(googleSignInUrl(returnTo ?? currentPath()));
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } catch (err) {
      // A 401 means the session was already gone: the 401 handler has done the rest.
      if (!(err instanceof ApiError && err.status === 401)) showToast(t('auth.signOutFailed'));
      return;
    }
    stateRef.current = { status: 'signedOut' };
    setState(stateRef.current);
    clearCheckoutSessionStorage();
    channelRef.current?.postMessage({ type: 'signedOut' } satisfies AuthMessage);
    showToast(t('auth.signedOut'));
    navigate('/', { replace: true });
  }, [navigate, showToast, t]);

  const updateUser = useCallback((user: User) => {
    if (stateRef.current.status !== 'signedIn') return; // signed out meanwhile: keep it that way
    stateRef.current = { status: 'signedIn', user };
    setState(stateRef.current);
  }, []);

  const session = useMemo<Session>(
    () => ({ state, signIn, signOut, updateUser }),
    [state, signIn, signOut, updateUser],
  );
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
