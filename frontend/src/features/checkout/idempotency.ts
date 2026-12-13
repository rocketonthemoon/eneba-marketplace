// Idempotency-Key rules for checkout (orders.md §3, US-4.3).
//
// The key lives in sessionStorage with a signature of the cart it was made
// for. The same cart reuses it (a double click or a network retry gets the
// same order back); any cart change makes a new one. After any 4xx, a 503
// or the redirect to the payment page, the key is forgotten, so the next
// "Pay now" is a new purchase.

import type { CartLine } from '@/shared/cart/cart';
import { CHECKOUT_IDEMPOTENCY_STORAGE_KEY } from '@/shared/session/session';

const STORAGE_KEY = CHECKOUT_IDEMPOTENCY_STORAGE_KEY;

/** The part of the cart the server hashes: product, quantity, shown price. */
export function cartSignature(lines: readonly CartLine[]): string {
  return lines
    .map((l) => `${l.productId}:${l.quantity}:${l.unitPriceCents}`)
    .sort()
    .join('|');
}

interface Stored {
  key: string;
  signature: string;
}

function read(): Stored | null {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    const s = data as Partial<Stored> | null;
    return typeof s?.key === 'string' && typeof s.signature === 'string' ? { key: s.key, signature: s.signature } : null;
  } catch {
    return null;
  }
}

/** The key for this cart: the saved one if the cart is unchanged, else a new one. */
export function keyFor(signature: string): string {
  const saved = read();
  if (saved && saved.signature === signature) return saved.key;
  const key = crypto.randomUUID();
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ key, signature }));
  } catch {
    // Storage blocked: the key still works for this click.
  }
  return key;
}

/** Forget the key: the next checkout is a new purchase. */
export function forgetKey(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing saved
  }
}
