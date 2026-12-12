// The /api/orders calls checkout makes (api-contracts.md, orders.md §1, §6).

import { apiRequest } from '@/shared/api/client';
import type { CartLine } from '@/shared/cart/cart';

export interface CheckoutAnswer {
  orderId: string;
  checkoutUrl: string;
}

/**
 * POST /api/orders/checkout. Retried automatically with the same key
 * (api-conventions.md §7): the server returns the same order for it.
 */
export function startCheckout(lines: readonly CartLine[], idempotencyKey: string): Promise<CheckoutAnswer> {
  return apiRequest<CheckoutAnswer>('/orders/checkout', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: {
      items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPriceCents: l.unitPriceCents })),
      waiverAccepted: true,
    },
    retry: true,
  });
}

export type OrderStatus = 'PENDING' | 'COMPLETED' | 'EXPIRED' | 'NEEDS_FULFILLMENT';

/** The part of `Order` the confirmation page reads. */
export interface OrderView {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalCents: number;
}

export async function getOrder(id: string, signal?: AbortSignal): Promise<OrderView> {
  const body = await apiRequest<{ order: OrderView }>(`/orders/${encodeURIComponent(id)}`, { signal });
  return body.order;
}
