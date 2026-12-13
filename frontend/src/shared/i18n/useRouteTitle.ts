import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import type { MessageKey } from './en';
import { useI18n } from './i18n';
import { stripLang } from './routing';

const EXACT_TITLES: Readonly<Record<string, MessageKey>> = {
  '/': 'title.home',
  '/store': 'title.store',
  '/store/filter': 'title.store',
  '/cart': 'title.cart',
  '/checkout': 'title.checkout',
  '/orders': 'title.orders',
  '/keys': 'title.keys',
  '/wishlist': 'title.wishlist',
  '/account': 'title.account',
  '/settings': 'title.settings',
  '/wallet': 'title.wallet',
  '/enebium': 'title.enebium',
  '/login': 'title.login',
};

function titleKeyForPath(pathname: string): MessageKey | null {
  const path = stripLang(pathname).split('?')[0];
  const exact = EXACT_TITLES[path];
  if (exact) return exact;
  if (path.startsWith('/product/')) return null;
  if (path.startsWith('/orders/') && path.endsWith('/confirmation')) return 'title.confirm';
  return 'title.notFound';
}

/** Keeps `document.title` aligned with the active route and language. */
export function useRouteTitle(): void {
  const location = useLocation();
  const { t } = useI18n();

  useEffect(() => {
    const key = titleKeyForPath(location.pathname);
    if (key) document.title = t(key);
  }, [location.pathname, t]);
}
