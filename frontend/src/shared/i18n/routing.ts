// The language lives in the URL: /en/... and /lt/... (user's choice). Pure path rules.
import type { Lang } from './translate';

function isLang(value: string): value is Lang {
  return value === 'en' || value === 'lt';
}

const PREFIX = /^\/(en|lt)(?=\/|\?|#|$)/;

/** The language a path starts with, or null for a path with no language. */
export function langFromPath(pathname: string): Lang | null {
  const first = pathname.split('/')[1] ?? '';
  return isLang(first) ? first : null;
}

/** The path inside the app, without its language: "/lt/store" → "/store", "/en" → "/". */
export function stripLang(path: string): string {
  const rest = path.replace(PREFIX, '');
  if (rest === '' || rest === '/') return '/';
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/**
 * An app path with the language in front, keeping its query and hash. A path
 * that already has a language gets the new one instead. Anything that isn't
 * an app path (another site, "//host") is returned untouched.
 */
export function withLang(path: string, lang: Lang): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || /^\/[\\/]/.test(path)) return path;
  let rest = path.replace(PREFIX, '');
  if (rest === '' || rest === '/') return `/${lang}`;
  if (rest.startsWith('?') || rest.startsWith('#')) return `/${lang}${rest}`;
  if (rest.startsWith('/?') || rest.startsWith('/#')) rest = rest.slice(1);
  if (!rest.startsWith('/') && !rest.startsWith('?') && !rest.startsWith('#')) rest = `/${rest}`;
  return `/${lang}${rest}`;
}

/** The same page in another language. */
export function swapLang(pathWithQuery: string, lang: Lang): string {
  return withLang(pathWithQuery, lang);
}

/** Builds a safe /login link preserving the current in-app return path when not already home/login. */
export function loginHref(from: string): string {
  if (!from.startsWith('/')) return '/login';
  if (from.startsWith('//')) return '/login';
  if (from.startsWith('/\\')) return '/login';
  const inApp = stripLang(from);
  if (inApp === '/' || inApp.startsWith('/login')) return '/login';
  return `/login?return_to=${encodeURIComponent(inApp)}`;
}
