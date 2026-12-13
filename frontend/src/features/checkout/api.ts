// The /api/orders calls checkout makes (api-contracts.md, orders.md §1, §6).

import { apiRequest } from '@/shared/api/client';
import type { CartLine } from '@/shared/cart/cart';
import type { OrderId, OrderStatus } from '@/shared/types';

export interface CheckoutAnswer {
  orderId: OrderId;
  checkoutUrl: string;
}

/**
 * POST /api/orders/checkout. Retried automatically with the same key
 * (api-conventions.md §7): the server returns the same order for it.
 */
export function startCheckout(lines: readonly CartLine[], idempotencyKey: string, signal?: AbortSignal): Promise<CheckoutAnswer> {
  return apiRequest<CheckoutAnswer>('/orders/checkout', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: {
      items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPriceCents: l.unitPriceCents })),
      waiverAccepted: true,
    },
    retry: true,
    signal,
  });
}

/** The part of `Order` the confirmation page reads. */
export interface OrderView {
  id: OrderId;
  orderNumber: string;
  status: OrderStatus;
  totalCents: number;
}

export async function getOrder(id: string, signal?: AbortSignal): Promise<OrderView> {
  const body = await apiRequest<{ order: OrderView }>(`/orders/${encodeURIComponent(id)}`, { signal });
  return body.order;
}
