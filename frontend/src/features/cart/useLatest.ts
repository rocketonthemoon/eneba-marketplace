import { useEffect, useState } from 'react';
import type { ProductSummary } from '@/shared/types';
import { latestProducts } from './api';
import { useCartEditor } from './CartProvider';

export type Latest =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; products: ReadonlyMap<string, ProductSummary> };

/**
 * Loads the current price and stock of every product in the cart, and keeps
 * the cart's prices current with them (US-4.2). Loads again when the set of
 * products changes, or when `reload` changes.
 */
export function useLatest(reload = 0): Latest {
  const { lines, applyLatest } = useCartEditor();
  const ids = lines.map((l) => l.productId).sort().join(',');
  const [latest, setLatest] = useState<{ ids: string; reload: number; value: Latest } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    latestProducts(ids ? ids.split(',') : [], controller.signal)
      .then((products) => {
        applyLatest(products);
        setLatest({ ids, reload, value: { status: 'ready', products } });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLatest({ ids, reload, value: { status: 'error' } });
      });
    return () => controller.abort();
  }, [ids, reload, applyLatest]);

  // An answer for another set of products is stale: show loading until the new one lands.
  return latest && latest.ids === ids && latest.reload === reload ? latest.value : { status: 'loading' };
}
