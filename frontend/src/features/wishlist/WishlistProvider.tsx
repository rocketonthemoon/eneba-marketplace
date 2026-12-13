import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/shared/api/client';
import { useI18n } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/message';
import { useSession } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { addToWishlist, getWishlist, removeFromWishlist } from './api';
import { failureMessage, flip } from './saved';

interface Wishlist {
  /** Ids saved by the signed-in buyer; empty when signed out. */
  ids: ReadonlySet<string>;
  /** Saves or removes, optimistically. Signed out is the caller's job (sign-in prompt). */
  toggle: (productId: string, title: string) => void;
  /** Ids removed in this visit, so the wishlist page drops them at once. */
  removed: ReadonlySet<string>;
}

const WishlistContext = createContext<Wishlist | null>(null);

function useWishlistSync(
  userId: string | null,
  apply: (next: ReadonlySet<string>) => void,
  resetSeq: () => void,
  resetRemoved: () => void,
) {
  useEffect(() => {
    resetSeq();
    resetRemoved();
    if (!userId) {
      apply(new Set());
      return;
    }
    const controller = new AbortController();
    getWishlist(controller.signal)
      .then((items) => apply(new Set(items.map((i) => i.product.id))))
      .catch((err: unknown) => {
        if (!controller.signal.aborted && !(err instanceof ApiError)) console.error(err);
      });
    return () => controller.abort();
  }, [userId, apply, resetSeq, resetRemoved]);
}

interface RollbackInput {
  err: unknown;
  adding: boolean;
  productId: string;
  idsRef: { current: ReadonlySet<string> };
  apply: (next: ReadonlySet<string>) => void;
  markRemoved: (gone: boolean) => void;
  notify: (message: Message) => void;
}

function rollbackIfUnchanged({ err, adding, productId, idsRef, apply, markRemoved, notify }: RollbackInput) {
  const now = idsRef.current;
  if (now.has(productId) === adding) {
    apply(flip(now, productId));
    markRemoved(adding);
  }
  if (err instanceof ApiError && err.status === 401) return;
  notify(failureMessage(err, adding));
}

/** Knows which products the signed-in buyer has saved, for every heart on the page. */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const { state } = useSession();
  const { showToast } = useApp();
  const { t } = useI18n();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const idsRef = useRef(ids);
  const opSeqRef = useRef(new Map<string, number>());
  const userId = state.status === 'signedIn' ? state.user.id : null;

  const apply = useCallback((next: ReadonlySet<string>) => {
    idsRef.current = next;
    setIds(next);
  }, []);

  const resetSeq = useCallback(() => opSeqRef.current.clear(), []);
  const resetRemoved = useCallback(() => setRemoved(new Set()), []);
  useWishlistSync(userId, apply, resetSeq, resetRemoved);

  const notify = useCallback((m: Message) => showToast(t(m.key, m.params)), [showToast, t]);

  const toggle = useCallback(
    (productId: string, title: string) => {
      const adding = !idsRef.current.has(productId);
      const seq = (opSeqRef.current.get(productId) ?? 0) + 1;
      opSeqRef.current.set(productId, seq);
      apply(flip(idsRef.current, productId));
      const markRemoved = (gone: boolean) => setRemoved((r) => (r.has(productId) === gone ? r : flip(r, productId)));
      markRemoved(!adding);
      const req = adding ? addToWishlist(productId) : removeFromWishlist(productId);
      req.then(
        () => {
          if (opSeqRef.current.get(productId) !== seq) return;
          notify({ key: adding ? 'wishlist.saved' : 'wishlist.removed', params: { title } });
        },
        (err: unknown) => {
          if (opSeqRef.current.get(productId) !== seq) return;
          rollbackIfUnchanged({ err, adding, productId, idsRef, apply, markRemoved, notify });
        },
      );
    },
    [apply, notify],
  );

  const value = useMemo<Wishlist>(() => ({ ids, toggle, removed }), [ids, toggle, removed]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): Wishlist {
  const wishlist = useContext(WishlistContext);
  if (!wishlist) throw new Error('useWishlist must be used inside WishlistProvider');
  return wishlist;
}
