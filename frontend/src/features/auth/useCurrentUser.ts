import { useSession, type User } from '@/shared/session/session';

/**
 * The signed-in user, for pages under RequireAuth. Anywhere else, read
 * useAuth().state instead: there the user may be signed out.
 */
export function useCurrentUser(): User {
  const { state } = useSession();
  if (state.status !== 'signedIn') throw new Error('useCurrentUser is only for pages under RequireAuth');
  return state.user;
}
