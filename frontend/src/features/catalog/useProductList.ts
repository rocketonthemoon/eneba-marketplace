import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/shared/api/client';
import type { ProductSummary } from '@/shared/types';
import { listProducts } from './api';

export type ListState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; products: ProductSummary[]; nextCursor: string | null; hasMore: boolean; loadingMore: boolean; moreFailed: boolean };

interface Held {
  key: string;
  attempt: number;
  state: ListState;
}

/**
 * The catalog for one API query (US-2.1, US-2.5). A new query starts again
 * from page one (US-2.3, US-2.4); `loadMore` appends the next page with the
 * cursor from the last one.
 */
export function useProductList(apiQuery: URLSearchParams) {
  const key = apiQuery.toString();
  const [attempt, setAttempt] = useState(0);
  const [held, setHeld] = useState<Held>({ key: '', attempt: -1, state: { status: 'loading' } });

  useEffect(() => {
    const controller = new AbortController();
    listProducts(new URLSearchParams(key), null, controller.signal)
      .then((page) =>
        setHeld({ key, attempt, state: { status: 'ready', products: page.products, nextCursor: page.nextCursor, hasMore: page.hasMore, loadingMore: false, moreFailed: false } }),
      )
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiError)) console.error(err);
        setHeld({ key, attempt, state: { status: 'error' } });
      });
    return () => controller.abort();
  }, [key, attempt]);

  // Until this query's own first page arrives, show the skeleton.
  const state = useMemo<ListState>(() => (held.key === key && held.attempt === attempt ? held.state : { status: 'loading' }), [held, key, attempt]);

  const loadMore = useCallback(() => {
    if (state.status !== 'ready' || !state.hasMore || state.loadingMore || !state.nextCursor) return;
    const cursor = state.nextCursor;
    const update = (fn: (s: Extract<ListState, { status: 'ready' }>) => ListState) =>
      setHeld((h) => (h.key === key && h.state.status === 'ready' ? { ...h, state: fn(h.state) } : h));
    update((s) => ({ ...s, loadingMore: true, moreFailed: false }));
    listProducts(new URLSearchParams(key), cursor)
      .then((page) =>
        update((s) =>
          s.nextCursor === cursor
            ? { ...s, products: [...s.products, ...page.products], nextCursor: page.nextCursor, hasMore: page.hasMore, loadingMore: false }
            : s,
        ),
      )
      .catch(() => update((s) => ({ ...s, loadingMore: false, moreFailed: true })));
  }, [state, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, loadMore, retry };
}
