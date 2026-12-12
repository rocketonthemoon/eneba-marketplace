// The /api/orders calls of the orders page (api-contracts.md "Orders").

import { apiRequest } from '@/shared/api/client';
import type { OrderId, OrderItemId } from '@/shared/types';
import type { OrderDetail, OrderPage, Reveal } from './types';

/** One page of the buyer's orders, newest first. */
export function listOrders(cursor: string | null, signal?: AbortSignal): Promise<OrderPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiRequest<OrderPage>(`/orders${query}`, { signal });
}

export async function getOrderDetail(id: OrderId, signal?: AbortSignal): Promise<OrderDetail> {
  const body = await apiRequest<{ order: OrderDetail }>(`/orders/${encodeURIComponent(id)}`, { signal });
  return body.order;
}

/**
 * Decrypts every key of one line (US-5.2). Never retried automatically: a
 * reveal is counted against the 10-a-minute limit (api-conventions.md §7).
 */
export function revealKeys(orderId: OrderId, orderItemId: OrderItemId): Promise<Reveal> {
  return apiRequest<Reveal>(`/orders/${encodeURIComponent(orderId)}/keys/reveal`, {
    method: 'POST',
    body: { orderItemId },
  });
}
