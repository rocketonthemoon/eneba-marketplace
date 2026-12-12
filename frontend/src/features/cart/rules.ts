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

/**
 * The most of one line the buyer may ask for: 10, or the stock when fewer
 * keys are left (US-4.1, edge case 4.1). `available` is unknown while the
 * latest stock is loading.
 */
export function maxQuantity(available?: number): number {
  return available === undefined ? MAX_QUANTITY : Math.max(1, Math.min(MAX_QUANTITY, available));
}

/** Sets a line's quantity, kept between 1 and maxQuantity(available); remove is its own button. */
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

function isSameDisplaySnapshot(l: CartLine, p: ProductSummary): boolean {
  if (p.priceCents !== l.unitPriceCents || p.title !== l.title) return false;
  return p.coverUrl === l.coverUrl && p.slug === l.slug;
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
    if (!p || isSameDisplaySnapshot(l, p)) return l;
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
  if (typeof v !== 'number' || !Number.isInteger(v)) return false;
  return v >= min && v <= max;
}

const LINE_TEXT_LIMITS = [
  ['slug', 300],
  ['title', 500],
  ['platform', 100],
  ['region', 100],
  ['coverUrl', 2000],
] as const;

function hasValidTextFields(record: Record<string, unknown>): boolean {
  return LINE_TEXT_LIMITS.every(([field, max]) => isText(record[field], max));
}

function isUniqueProductUuid(value: unknown, seen: ReadonlySet<string>): value is string {
  if (!isText(value, 36) || !UUID.test(value)) return false;
  return !seen.has(value);
}

function parseCartLineRecord(item: unknown, seen: Set<string>): CartLine | null {
  if (typeof item !== 'object' || item === null) return null;
  const l = item as Record<string, unknown>;
  if (!isUniqueProductUuid(l.productId, seen)) return null;
  if (!hasValidTextFields(l)) return null;
  if (!isCount(l.unitPriceCents, 0, 100_000_000) || !isCount(l.quantity, 1, MAX_QUANTITY)) return null;

  seen.add(l.productId);
  return {
    productId: l.productId,
    slug: l.slug as string,
    title: l.title as string,
    platform: l.platform as string,
    region: l.region as string,
    coverUrl: l.coverUrl as string,
    unitPriceCents: l.unitPriceCents,
    quantity: l.quantity,
  };
}

function extractStoredLinesArray(raw: string | null): unknown[] | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { lines?: unknown } | null;
    return Array.isArray(data?.lines) ? data.lines : null;
  } catch {
    return null;
  }
}

/**
 * Reads a saved cart. Anything that isn't a valid line is dropped: storage
 * is written by other code and other versions, and can be edited by hand.
 * Duplicates keep the first line; at most MAX_LINES lines are kept.
 */
export function parseStoredCart(raw: string | null): CartLine[] {
  const items = extractStoredLinesArray(raw);
  if (!items) return [];
  const out: CartLine[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (out.length >= MAX_LINES) break;
    const parsed = parseCartLineRecord(item, seen);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function serializeCart(lines: readonly CartLine[]): string {
  return JSON.stringify({ lines });
}
