import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { useSession } from '../session/session';
import { PageSkeleton } from '../ui/PageSkeleton';
import { useI18n } from './i18n';
import { withLang } from './routing';
import { isLang } from './translate';
import { useRouteTitle } from './useRouteTitle';

/** The parent route of every page, `/:lang`: a first segment that isn't a language gets one put in front. */
export function LangGate() {
  const { lang } = useParams();
  return isLang(lang) ? <LocalizedOutlet /> : <AddLang />;
}

function LocalizedOutlet() {
  useRouteTitle();
  return <Outlet />;
}

/**
 * Sends a path with no language (an old bookmark, the backend's sign-in and
 * checkout redirects) to the same page in the buyer's language: the signed-in
 * account's saved one, else this browser's last one, else English.
 */
export function AddLang() {
  const location = useLocation();
  const { state } = useSession();
  const { preferred } = useI18n();
  if (state.status === 'loading') return <PageSkeleton />;
  const lang = state.status === 'signedIn' && isLang(state.user.language) ? state.user.language : preferred;
  const raw = location.pathname + location.search + location.hash;
  const safePath = /^[a-z][a-z0-9+.-]*:/i.test(raw) || /^\/[\\/]/.test(raw) ? '/' : raw;
  return <Navigate to={withLang(safePath, lang)} replace />;
}
