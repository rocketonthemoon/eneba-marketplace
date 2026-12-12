// Optimistic wishlist ids (US-3.1, US-3.2). Pure, so the rules are plain.

import { ApiError } from '@/shared/api/client';
import type { Message } from '@/shared/i18n/message';

/** The set after a click: the heart flips at once, before the API answers. */
export function flip(ids: ReadonlySet<string>, productId: string): Set<string> {
  const next = new Set(ids);
  if (next.has(productId)) next.delete(productId);
  else next.add(productId);
  return next;
}

/** What to tell the buyer when a save or removal failed and was rolled back. */
export function failureMessage(err: unknown, adding: boolean): Message {
  if (err instanceof ApiError) {
    const details = err.details as { limit?: unknown } | undefined;
    if (adding && err.code === 'VALIDATION_FAILED' && typeof details?.limit === 'number') {
      return { key: 'wishlist.error.full', params: { limit: details.limit } };
    }
    if (err.code === 'PRODUCT_NOT_FOUND') return { key: 'wishlist.error.gone' };
  }
  return { key: adding ? 'wishlist.error.save' : 'wishlist.error.remove' };
}
