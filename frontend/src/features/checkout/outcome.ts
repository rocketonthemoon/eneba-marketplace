// What the checkout page does with each answer (US-4.3, orders.md §1, §3).
// Pure, so every error code's handling can be read in one place.

import { ApiError } from '@/shared/api/client';

export type Outcome =
  /** 201/200: go to the payment page. */
  | { kind: 'redirect'; url: string; orderId: string }
  /** 409 PRICE_CHANGED: the cart takes the new prices; the buyer reviews and pays again. */
  | { kind: 'prices'; prices: Map<string, number> }
  /** 409 OUT_OF_STOCK: what is left of each short line. */
  | { kind: 'stock'; available: Map<string, number> }
  /** 404 PRODUCT_NOT_FOUND: these lines leave the cart. */
  | { kind: 'gone'; productIds: string[] }
  /** 409 ORDER_ALREADY_FINALIZED (not EXPIRED): open that order. */
  | { kind: 'open'; orderId: string }
  /** Anything else: a message, and whether the key must change. */
  | { kind: 'message'; text: string; link?: 'orders' };

interface Item {
  productId?: unknown;
  unitPriceCents?: unknown;
  available?: unknown;
}

function items(details: unknown): Item[] {
  const list = (details as { items?: unknown } | null | undefined)?.items;
  return Array.isArray(list) ? (list.filter((i) => typeof i === 'object' && i !== null) as Item[]) : [];
}

/** Only an http(s) URL is followed; anything else is treated as a failure. */
export function safeCheckoutUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url, window.location.origin);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export const GENERIC_FAILURE = 'Something went wrong and nothing was charged. Please try again.';

/** The outcome of a failed checkout call. */
export function failureOutcome(err: unknown): Outcome {
  if (!(err instanceof ApiError)) return { kind: 'message', text: GENERIC_FAILURE };
  switch (err.code) {
    case 'PRICE_CHANGED': {
      const prices = new Map<string, number>();
      for (const i of items(err.details)) {
        if (typeof i.productId === 'string' && typeof i.unitPriceCents === 'number') prices.set(i.productId, i.unitPriceCents);
      }
      return { kind: 'prices', prices };
    }
    case 'OUT_OF_STOCK': {
      const available = new Map<string, number>();
      for (const i of items(err.details)) {
        if (typeof i.productId === 'string' && typeof i.available === 'number') available.set(i.productId, i.available);
      }
      return { kind: 'stock', available };
    }
    case 'PRODUCT_NOT_FOUND':
      return { kind: 'gone', productIds: items(err.details).flatMap((i) => (typeof i.productId === 'string' ? [i.productId] : [])) };
    case 'ORDER_ALREADY_FINALIZED': {
      const d = err.details as { orderId?: unknown; status?: unknown } | undefined;
      if (d?.status !== 'EXPIRED' && typeof d?.orderId === 'string') return { kind: 'open', orderId: d.orderId };
      return { kind: 'message', text: "That checkout didn't go through and nothing was charged. Press Pay now to start again." };
    }
    case 'PENDING_ORDER_LIMIT':
      return { kind: 'message', text: 'You already have 2 unpaid orders. Finish one, or wait for it to expire (15 minutes), then try again.', link: 'orders' };
    case 'WAIVER_REQUIRED':
      return { kind: 'message', text: 'Please accept the withdrawal waiver to continue.' };
    case 'SERVICE_UNAVAILABLE':
      return { kind: 'message', text: 'Payment service temporarily unavailable. Nothing was charged; please try again in a minute.' };
    case 'RATE_LIMITED':
      return { kind: 'message', text: 'Too many attempts. Please wait a minute and try again.' };
    case 'NETWORK_ERROR':
    case 'TIMEOUT':
      return { kind: 'message', text: "We couldn't reach the server. Check your orders before trying again.", link: 'orders' };
    default:
      return { kind: 'message', text: GENERIC_FAILURE };
  }
}

/**
 * Whether the Idempotency-Key must change after this failure (orders.md §3):
 * any 4xx and a 503 make a new key; a lost answer keeps it, so trying again
 * returns the same order instead of making a second one.
 */
export function needsNewKey(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return (err.status >= 400 && err.status < 500) || err.status === 503;
}
