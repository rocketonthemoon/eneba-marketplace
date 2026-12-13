// Which order this tab's checkout started (orders.md §6).
//
// The confirmation page empties the cart only for the order the buyer just
// paid for here. Opening an older order's confirmation URL later (a bookmark,
// the history) must not wipe a newer cart.

import { PENDING_ORDER_STORAGE_KEY } from '@/shared/session/session';

const STORAGE_KEY = PENDING_ORDER_STORAGE_KEY;

/** Remember the order before leaving for the payment page. */
export function rememberPendingOrder(orderId: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, orderId);
  } catch {
    // Storage blocked: the cart is then kept, which is the safe side.
  }
}

/**
 * Whether `orderId` is the order this tab's checkout started. When it is,
 * it is forgotten, so the cart is emptied once.
 */
export function takePendingOrder(orderId: string): boolean {
  try {
    if (sessionStorage.getItem(STORAGE_KEY) !== orderId) return false;
    sessionStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
