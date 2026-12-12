// The /api/products calls (api-contracts.md, search.md).

import { apiRequest } from '@/shared/api/client';
import type { ProductDetail, ProductSummary } from '@/shared/types';

export interface ProductPage {
  products: ProductSummary[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface Suggestion {
  slug: string;
  title: string;
  coverUrl: string;
  priceCents: number;
}

/** One page of the catalog. `query` is a search.md query string without the cursor. */
export function listProducts(query: URLSearchParams, cursor: string | null, signal?: AbortSignal): Promise<ProductPage> {
  const params = new URLSearchParams(query);
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return apiRequest<ProductPage>(`/products${qs ? `?${qs}` : ''}`, { signal });
}

/** Up to 5 suggestions for the header search (US-2.2). */
export async function autocomplete(q: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const body = await apiRequest<{ suggestions: Suggestion[] }>(`/products/autocomplete?q=${encodeURIComponent(q)}`, { signal });
  return body.suggestions;
}

/** The product page. A 404 (unknown or inactive) is thrown as ApiError PRODUCT_NOT_FOUND. */
export async function getProduct(slug: string, signal?: AbortSignal): Promise<ProductDetail> {
  const body = await apiRequest<{ product: ProductDetail }>(`/products/${encodeURIComponent(slug)}`, { signal });
  return body.product;
}
