import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CartContext, type Cart, type CartLine } from '@/shared/cart/cart';
import type { Message } from '@/shared/i18n/message';
import { useI18n } from '@/shared/i18n/i18n';
import { useSession } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import type { ProductSummary } from '@/shared/types';
import { addLine, itemCount, parseStoredCart, removeLines, serializeCart, setQuantity, storageKey, withLatest, withPrices, type AddOutcome } from './rules';

/** The cart and the edits only the cart and checkout pages make. */
export interface CartEditor extends Cart {
  /** `available` is the latest stock, when known: the quantity is capped by it. */
  setQuantity: (productId: string, quantity: number, available?: number) => void;
  removeMany: (productIds: readonly string[]) => void;
  /** Keeps the cart's prices and titles current (US-4.2). */
  applyLatest: (latest: ReadonlyMap<string, ProductSummary>) => void;
  /** New prices from a 409 PRICE_CHANGED. */
  applyPrices: (prices: ReadonlyMap<string, number>) => void;
  /** Empties the cart once its order is paid. */
  clear: () => void;
}

const CartEditorContext = createContext<CartEditor | null>(null);

function addMessage(outcome: AddOutcome, title: string): Message {
  switch (outcome.kind) {
    case 'added':
      return { key: 'cart.added', params: { title } };
    case 'capped':
      return outcome.byStock ? { key: 'cart.onlyLeft', params: { max: outcome.max, title } } : { key: 'cart.atMost', params: { max: outcome.max } };
    case 'outOfStock':
      return { key: 'cart.outOfStock' };
    case 'full':
      return { key: 'cart.full' };
  }
}

function load(userId: string | null): CartLine[] {
  if (!userId) return [];
  try {
    return parseStoredCart(localStorage.getItem(storageKey(userId)));
  } catch {
    return []; // storage blocked (private mode, policy)
  }
}

function useCartPersistence(owner: string | null, lines: readonly CartLine[], commit: (next: readonly CartLine[]) => void) {
  useEffect(() => {
    if (!owner) return;
    const key = storageKey(owner);
    const serialized = serializeCart(lines);
    try {
      if (localStorage.getItem(key) !== serialized) localStorage.setItem(key, serialized);
    } catch {
      // Quota or blocked storage: the cart still works for this visit.
    }
  }, [owner, lines]);

  // Keep open tabs signed in as the same buyer in sync when another tab edits the cart.
  useEffect(() => {
    if (!owner) return;
    const key = storageKey(owner);
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== localStorage || e.key !== key) return;
      commit(parseStoredCart(e.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [owner, commit]);
}

/**
 * The signed-in buyer's cart (US-4.1, US-4.2). It lives in the browser
 * (edge case 4.3), saved per user, and is empty while signed out.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { state } = useSession();
  const { showToast } = useApp();
  const { t } = useI18n();
  const userId = state.status === 'signedIn' ? state.user.id : null;
  const [owner, setOwner] = useState<string | null>(userId);
  const [lines, setLines] = useState<readonly CartLine[]>(() => load(userId));
  const linesRef = useRef(lines);

  // Another user signed in (or out): show their cart. Done while rendering,
  // not in an effect, so the old cart never flashes (React docs: "adjusting
  // state when a prop changes").
  if (owner !== userId) {
    const next = load(userId);
    linesRef.current = next;
    setOwner(userId);
    setLines(next);
  }

  const commit = useCallback((next: readonly CartLine[]) => {
    if (next === linesRef.current) return;
    linesRef.current = next;
    setLines(next);
  }, []);

  useCartPersistence(owner, lines, commit);

  const add = useCallback(
    (product: ProductSummary): boolean => {
      const { lines: next, outcome } = addLine(linesRef.current, product);
      if (outcome.kind === 'added') commit(next);
      const message = addMessage(outcome, product.title);
      showToast(t(message.key, message.params));
      return outcome.kind === 'added' || outcome.kind === 'capped';
    },
    [commit, showToast, t],
  );

  // Stable functions: pages put them in effect dependencies.
  const actions = useMemo(
    () => ({
      remove: (productId: string) => commit(removeLines(linesRef.current, [productId])),
      removeMany: (productIds: readonly string[]) => commit(removeLines(linesRef.current, productIds)),
      setQuantity: (productId: string, quantity: number, available?: number) =>
        commit(setQuantity(linesRef.current, productId, quantity, available)),
      applyLatest: (latest: ReadonlyMap<string, ProductSummary>) => commit(withLatest(linesRef.current, latest)),
      applyPrices: (prices: ReadonlyMap<string, number>) => commit(withPrices(linesRef.current, prices)),
      clear: () => commit([]),
    }),
    [commit],
  );

  const editor = useMemo<CartEditor>(() => ({ lines, count: itemCount(lines), add, ...actions }), [lines, add, actions]);

  return (
    <CartContext.Provider value={editor}>
      <CartEditorContext.Provider value={editor}>{children}</CartEditorContext.Provider>
    </CartContext.Provider>
  );
}

export function useCartEditor(): CartEditor {
  const editor = useContext(CartEditorContext);
  if (!editor) throw new Error('useCartEditor must be used inside CartProvider');
  return editor;
}
