import { useEffect, useMemo, useState } from 'react';
import { Link } from '@/shared/i18n/router';
import { ApiError } from '@/shared/api/client';
import type { MessageKey } from '@/shared/i18n/en';
import { useI18n } from '@/shared/i18n/i18n';
import { pluralForm } from '@/shared/i18n/translate';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';
import { discountPercent } from '@/shared/money/money';
import { HeartIcon } from '@/shared/ui/EnebaIcons';
import { ProductCard } from '@/shared/ui/ProductCard';
import { getWishlist, type WishlistItem } from './api';
import { WishlistHeart } from './WishlistHeart';
import { useWishlist } from './WishlistProvider';

type WishlistSort = 'recent' | 'price-asc' | 'price-desc' | 'discount';

const SORTS: { id: WishlistSort; label: MessageKey }[] = [
  { id: 'recent', label: 'wishlist.sort.recent' },
  { id: 'price-asc', label: 'wishlist.sort.priceAsc' },
  { id: 'price-desc', label: 'wishlist.sort.priceDesc' },
  { id: 'discount', label: 'wishlist.sort.discount' },
];

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: WishlistItem[] };

/** Sorts the (at most 100) saved items on the page; the API returns newest first. */
function sortItems(items: WishlistItem[], sort: WishlistSort): WishlistItem[] {
  if (sort === 'recent') return items;
  const discount = (i: WishlistItem) => discountPercent(i.product.priceCents, i.product.originalPriceCents) ?? 0;
  return [...items].sort((a, b) => {
    if (sort === 'price-asc') return a.product.priceCents - b.product.priceCents;
    if (sort === 'price-desc') return b.product.priceCents - a.product.priceCents;
    return discount(b) - discount(a);
  });
}

/** /wishlist (US-3.3): saved products, deactivated ones already left out by the API. */
export function WishlistPage() {
  const { lang, t } = useI18n();
  const { removed } = useWishlist();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [sort, setSort] = useState<WishlistSort>('recent');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getWishlist(controller.signal)
      .then((items) => setLoad({ status: 'ready', items }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiError)) console.error(err);
        setLoad({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  // A heart clicked on this page removes the card at once (optimistic, US-3.2).
  const items = useMemo(
    // The page's own list, less anything removed since: it never waits on the provider's ids.
    () => (load.status === 'ready' ? sortItems(load.items.filter((i) => !removed.has(i.product.id)), sort) : []),
    [load, removed, sort],
  );

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />
      <main id="main-content" tabIndex={-1} className="eneba-section" style={{ paddingTop: 32, paddingBottom: 40, backgroundColor: 'var(--color-bg-primary)' }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 'var(--fs-26)', fontWeight: 800, margin: 0, color: 'var(--color-text)' }}>{t('wishlist.title')}</h1>
            {load.status === 'ready' && items.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, maxWidth: '100%' }}>
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                  {t(`wishlist.count.${pluralForm(lang, items.length)}` as const, { count: items.length })}
                </span>
                <select
                  aria-label={t('wishlist.sortLabel')}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as WishlistSort)}
                  style={{ height: 40, padding: '0 10px', backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontSize: 13, fontWeight: 800, maxWidth: '100%' }}
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id} style={{ backgroundColor: '#290e67', color: '#fff' }}>{t(s.label)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {load.status === 'loading' ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }} aria-busy="true">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="eneba-skeleton-card" />
              ))}
            </div>
          ) : load.status === 'error' ? (
            <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36, gap: 12 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{t('wishlist.loadFailed')}</span>
              <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={() => { setLoad({ status: 'loading' }); setAttempt((n) => n + 1); }}>
                {t('common.tryAgain')}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 48, gap: 12 }}>
              <HeartIcon size={34} />
              <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>{t('wishlist.empty')}</h2>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{t('wishlist.emptyHint')}</span>
              <Link to="/store" className="eneba-btn-primary" style={{ width: 180, height: 40 }}>
                {t('wishlist.browse')}
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              {items.map(({ product }) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  heart={(layout) => <WishlistHeart productId={product.id} title={product.title} layout={layout} />}
                />
              ))}
            </div>
          )}
        </div>
      </main>
      <StoreFooterFull />
    </div>
  );
}
