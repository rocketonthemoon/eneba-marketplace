// Optimistic wishlist ids (US-3.1, US-3.2). Pure, so the rules are plain.

import { ApiError } from '@/shared/api/client';

/** The set after a click: the heart flips at once, before the API answers. */
export function flip(ids: ReadonlySet<string>, productId: string): Set<string> {
  const next = new Set(ids);
  if (next.has(productId)) next.delete(productId);
  else next.add(productId);
  return next;
}

/** What to tell the buyer when a save or removal failed and was rolled back. */
export function failureMessage(err: unknown, adding: boolean): string {
  if (err instanceof ApiError) {
    const details = err.details as { limit?: unknown } | undefined;
    if (adding && err.code === 'VALIDATION_FAILED' && typeof details?.limit === 'number') {
      return `Your wishlist is full (${details.limit} products). Remove one to save another.`;
    }
    if (err.code === 'PRODUCT_NOT_FOUND') return 'This product is no longer available.';
  }
  return adding ? "Couldn't save to your wishlist. Please try again." : "Couldn't remove it from your wishlist. Please try again.";
}
