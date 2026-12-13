import { Outlet } from 'react-router-dom';
import { Navigate, useLocation } from '@/shared/i18n/router';
import { useSession } from '@/shared/session/session';
import { PageSkeleton } from '@/shared/ui/PageSkeleton';
import { loginPath } from './returnPath';

/**
 * Wraps the guarded pages (US-1.4, api-conventions.md §6): signed out goes to
 * /login, which comes back here after sign-in.
 */
export function RequireAuth() {
  const { state } = useSession();
  const location = useLocation();
  if (state.status === 'loading') return <PageSkeleton />;
  if (state.status === 'signedOut') return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  return <Outlet key={state.user.id} />;
}
