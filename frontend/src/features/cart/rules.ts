// Cart rules (US-4.1, US-4.2, edge cases 4.3, 4.4). Pure functions, so each
// rule can be read and checked without a browser.

import type { CartLine } from '@/shared/cart/cart';
import type { ProductSummary } from '@/shared/types';

/** At most 10 of one product and 50 different products (US-4.1, orders.md §1). */
export const MAX_QUANTITY = 10;
export const MAX_LINES = 50;

/** What happened when the buyer clicked "Add to cart". */
export type AddOutcome =
  | { kind: 'added' }
  | { kind: 'capped'; max: number; byStock: boolean } // already at the cap: "Only X left"
  | { kind: 'outOfStock' }
  | { kind: 'full' }; // 50 different products already

/** The cart after adding one of `product`, merged by product id. */
export function addLine(lines: readonly CartLine[], product: ProductSummary): { lines: CartLine[]; outcome: AddOutcome } {
  const max = Math.min(MAX_QUANTITY, product.availableCount);
  if (max <= 0) return { lines: [...lines], outcome: { kind: 'outOfStock' } };
  const idx = lines.findIndex((l) => l.productId === product.id);
  if (idx < 0) {
    if (lines.length >= MAX_LINES) return { lines: [...lines], outcome: { kind: 'full' } };
    return { lines: [...lines, lineFor(product, 1)], outcome: { kind: 'added' } };
  }
  const current = lines[idx];
  if (current.quantity >= max) {
    return { lines: [...lines], outcome: { kind: 'capped', max, byStock: product.availableCount < MAX_QUANTITY } };
  }
  const next = [...lines];
  next[idx] = { ...lineFor(product, current.quantity + 1) };
  return { lines: next, outcome: { kind: 'added' } };
}

function lineFor(product: ProductSummary, quantity: number): CartLine {
  return {
    productId: product.id,
    slug: product.slug,
    title: product.title,
    platform: product.platform,
    region: product.region,
    coverUrl: product.coverUrl,
    unitPriceCents: product.priceCents,
    quantity,
  };
}

/** The cart with one line's quantity set; below 1 is 1 (remove is its own button). */
/**
 * The most of one line the buyer may ask for: 10, or the stock when fewer
 * keys are left (US-4.1, edge case 4.1). `available` is unknown while the
 * latest stock is loading.
 */
export function maxQuantity(available?: number): number {
  return available === undefined ? MAX_QUANTITY : Math.max(1, Math.min(MAX_QUANTITY, available));
}

/** Sets a line's quantity, kept between 1 and maxQuantity(available). */
export function setQuantity(lines: readonly CartLine[], productId: string, quantity: number, available?: number): CartLine[] {
  const q = Math.max(1, Math.min(maxQuantity(available), Math.trunc(quantity)));
  return lines.map((l) => (l.productId === productId && l.quantity !== q ? { ...l, quantity: q } : l));
}

export function removeLines(lines: readonly CartLine[], productIds: readonly string[]): CartLine[] {
  const gone = new Set(productIds);
  return lines.filter((l) => !gone.has(l.productId));
}

/** Keys in the cart, for the header badge. */
export function itemCount(lines: readonly CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function totalCents(lines: readonly CartLine[]): number {
  return lines.reduce((n, l) => n + l.unitPriceCents * l.quantity, 0);
}

/** Whether one line can be bought right now, from the latest catalog data. */
export type LineStatus =
  | { kind: 'ok' }
  | { kind: 'short'; available: number } // "Only X available"
  | { kind: 'outOfStock' } // "Out of stock — remove to proceed"
  | { kind: 'gone' }; // deactivated or deleted: "No longer available"

export function lineStatus(line: CartLine, latest: ProductSummary | undefined): LineStatus {
  if (!latest) return { kind: 'gone' };
  if (latest.availableCount <= 0) return { kind: 'outOfStock' };
  if (line.quantity > latest.availableCount) return { kind: 'short', available: latest.availableCount };
  return { kind: 'ok' };
}

/**
 * The cart with the latest titles, covers and prices (US-4.2: the cart shows
 * the current price, never a stale one). Returns the same array when nothing
 * changed, so callers can skip a state update.
 */
export function withLatest(lines: readonly CartLine[], latest: ReadonlyMap<string, ProductSummary>): readonly CartLine[] {
  let changed = false;
  const next = lines.map((l) => {
    const p = latest.get(l.productId);
    if (!p) return l;
    if (p.priceCents === l.unitPriceCents && p.title === l.title && p.coverUrl === l.coverUrl && p.slug === l.slug) return l;
    changed = true;
    return { ...l, unitPriceCents: p.priceCents, title: p.title, coverUrl: p.coverUrl, slug: p.slug, platform: p.platform, region: p.region };
  });
  return changed ? next : lines;
}

/** The cart with new prices from a 409 PRICE_CHANGED (`details.items`). */
export function withPrices(lines: readonly CartLine[], prices: ReadonlyMap<string, number>): CartLine[] {
  return lines.map((l) => {
    const p = prices.get(l.productId);
    return p === undefined || p === l.unitPriceCents ? l : { ...l, unitPriceCents: p };
  });
}

// ---------------------------------------------------------------------------
// Storage: the cart is client-side (edge case 4.3), one per signed-in user,
// so two accounts on one browser never see each other's cart.
// ---------------------------------------------------------------------------

const STORAGE_PREFIX = 'eneba_cart_v1:';

export function storageKey(userId: string): string {
  return STORAGE_PREFIX + userId;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isText(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.length <= max;
}

function isCount(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

/**
 * Reads a saved cart. Anything that isn't a valid line is dropped: storage
 * is written by other code and other versions, and can be edited by hand.
 * Duplicates keep the first line; at most MAX_LINES lines are kept.
 */
export function parseStoredCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const items = (data as { lines?: unknown } | null)?.lines;
  if (!Array.isArray(items)) return [];
  const out: CartLine[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (out.length >= MAX_LINES) break;
    if (typeof item !== 'object' || item === null) continue;
    const l = item as Record<string, unknown>;
    if (
      !isText(l.productId, 36) || !UUID.test(l.productId) || seen.has(l.productId) ||
      !isText(l.slug, 300) || !isText(l.title, 500) || !isText(l.platform, 100) ||
      !isText(l.region, 100) || !isText(l.coverUrl, 2000) ||
      !isCount(l.unitPriceCents, 0, 100_000_000) || !isCount(l.quantity, 1, MAX_QUANTITY)
    ) {
      continue;
    }
    seen.add(l.productId);
    out.push({
      productId: l.productId,
      slug: l.slug,
      title: l.title,
      platform: l.platform,
      region: l.region,
      coverUrl: l.coverUrl,
      unitPriceCents: l.unitPriceCents,
      quantity: l.quantity,
    });
  }
  return out;
}

export function serializeCart(lines: readonly CartLine[]): string {
  return JSON.stringify({ lines });
}
