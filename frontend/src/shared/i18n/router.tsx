// React Router, language-aware (the language lives in the URL: /en/..., /lt/...).
// Same names and props as react-router-dom's: an app path like "/store" is
// sent to "/lt/store", and useLocation reports paths without the language, so
// pages compare "/account" as before. Relative paths ("?tab=x") pass through.
import { forwardRef, useCallback, useMemo } from 'react';
import {
  Link as RouterLink,
  Navigate as RouterNavigate,
  useLocation as useRouterLocation,
  useNavigate as useRouterNavigate,
  type LinkProps,
  type Location,
  type NavigateOptions,
  type NavigateProps,
  type To,
} from 'react-router-dom';
import { useI18n } from './i18n';
import { stripLang, withLang } from './routing';
import type { Lang } from './translate';

function isAppPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//');
}

/** `to` with the language in front, when it is an app path. */
export function localize(to: To, lang: Lang): To {
  if (typeof to === 'string') return isAppPath(to) ? withLang(to, lang) : to;
  if (to.pathname && isAppPath(to.pathname)) return { ...to, pathname: withLang(to.pathname, lang) };
  return to;
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, ...rest }, ref) {
  const { lang } = useI18n();
  return <RouterLink ref={ref} to={localize(to, lang)} {...rest} />;
});

export function Navigate({ to, ...rest }: NavigateProps) {
  const { lang } = useI18n();
  return <RouterNavigate to={localize(to, lang)} {...rest} />;
}

export function useNavigate(): (to: To | number, options?: NavigateOptions) => void {
  const navigate = useRouterNavigate();
  const { lang } = useI18n();
  return useCallback(
    (to: To | number, options?: NavigateOptions) => {
      if (typeof to === 'number') void navigate(to);
      else void navigate(localize(to, lang), options);
    },
    [navigate, lang],
  );
}

/** The location with the language taken off its path. */
export function useLocation(): Location {
  const location = useRouterLocation();
  return useMemo(() => ({ ...location, pathname: stripLang(location.pathname) }), [location]);
}
