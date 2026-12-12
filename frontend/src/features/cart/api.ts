// The catalog call the cart makes (search.md: `ids`).

import { apiRequest } from '@/shared/api/client';
import type { ProductSummary } from '@/shared/types';

/**
 * The current price and stock of the cart's products, in one call. Unknown
 * and deactivated products are simply missing from the answer.
 */
export async function latestProducts(ids: readonly string[], signal?: AbortSignal): Promise<Map<string, ProductSummary>> {
  if (ids.length === 0) return new Map();
  const params = new URLSearchParams({ ids: ids.join(',') });
  const body = await apiRequest<{ products: ProductSummary[] }>(`/products?${params}`, { signal });
  return new Map(body.products.map((p) => [p.id, p]));
}
