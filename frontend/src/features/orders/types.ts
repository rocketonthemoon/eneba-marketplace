// The orders feature's view of the API (api-contracts.md "Orders",
// orders.md §7).

import type { OrderId, OrderItemId, OrderStatus, ProductId } from '@/shared/types';

/** One row of `GET /api/orders`. `itemCount` is the number of keys bought. */
export interface OrderSummary {
  id: OrderId;
  orderNumber: string;
  status: OrderStatus;
  totalCents: number;
  itemCount: number;
  createdAt: string;
}

export interface OrderPage {
  orders: OrderSummary[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface LineProduct {
  id: ProductId;
  slug: string;
  title: string;
  platform: string;
  coverUrl: string;
}

/** One order line: one product, possibly several keys. Codes are never here. */
export interface OrderLine {
  id: OrderItemId;
  product: LineProduct;
  quantity: number;
  unitPriceCents: number;
  revealed: boolean;
}

/** `GET /api/orders/:id`. */
export interface OrderDetail extends OrderSummary {
  currency: string;
  completedAt: string | null;
  items: OrderLine[];
}

/** `POST /api/orders/:id/keys/reveal`: every key of one line, decrypted now. */
export interface Reveal {
  orderItemId: OrderItemId;
  codes: string[];
  activationSteps: string[];
}
