// The /api/wishlist calls (api-contracts.md, US-3.1–3.3).

import { apiRequest } from '@/shared/api/client';
import type { ProductSummary } from '@/shared/types';

export interface WishlistItem {
  product: ProductSummary;
  addedAt: string;
}

/** Saved products, newest first; deactivated ones are already left out. */
export async function getWishlist(signal?: AbortSignal): Promise<WishlistItem[]> {
  const body = await apiRequest<{ items: WishlistItem[] }>('/wishlist', { signal });
  return body.items;
}

export async function addToWishlist(productId: string): Promise<void> {
  await apiRequest<{ productId: string }>('/wishlist', { method: 'POST', body: { productId } });
}

export async function removeFromWishlist(productId: string): Promise<void> {
  await apiRequest<void>(`/wishlist/${encodeURIComponent(productId)}`, { method: 'DELETE' });
}
