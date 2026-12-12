import { useEffect, useMemo, useState } from 'react';
import { Link } from '@/shared/i18n/router';
import { ApiError } from '@/shared/api/client';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';
import { discountPercent } from '@/shared/money/money';
import { HeartIcon } from '@/shared/ui/EnebaIcons';
import { ProductCard } from '@/shared/ui/ProductCard';
import { getWishlist, type WishlistItem } from './api';
import { WishlistHeart } from './WishlistHeart';
import { useWishlist } from './WishlistProvider';

type WishlistSort = 'recent' | 'price-asc' | 'price-desc' | 'discount';

const SORTS: { id: WishlistSort; label: string }[] = [
  { id: 'recent', label: 'Recently added' },
  { id: 'price-asc', label: 'Price: Low → High' },
  { id: 'price-desc', label: 'Price: High → Low' },
  { id: 'discount', label: 'Biggest discount' },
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
      <section className="eneba-section" style={{ paddingTop: 32, paddingBottom: 40, backgroundColor: 'var(--color-bg-primary)' }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 'var(--fs-26)', fontWeight: 800, margin: 0, color: 'var(--color-text)' }}>Wishlist</h1>
            {load.status === 'ready' && items.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                  {items.length} {items.length === 1 ? 'product' : 'products'}
                </span>
                <select
                  aria-label="Sort wishlist"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as WishlistSort)}
                  style={{ height: 40, padding: '0 10px', backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontSize: 13, fontWeight: 800 }}
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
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
              <span style={{ fontSize: 18, fontWeight: 800 }}>We couldn't load your wishlist</span>
              <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={() => { setLoad({ status: 'loading' }); setAttempt((n) => n + 1); }}>
                Try again
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 48, gap: 12 }}>
              <HeartIcon size={34} />
              <span style={{ fontSize: 20, fontWeight: 800 }}>Your wishlist is empty</span>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Tap the heart on any product to save it here.</span>
              <Link to="/store" className="eneba-btn-primary" style={{ width: 180, height: 40 }}>
                Browse the store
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
      </section>
      <StoreFooterFull />
    </div>
  );
}
