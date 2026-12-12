// How orders and keys are shown (US-5.1–5.3, edge cases 6.4, 6.5). Pure
// functions, so the rules can be read and checked without a browser.

import { ApiError, NETWORK_ERROR, TIMEOUT } from '@/shared/api/client';
import type { OrderStatus } from '@/shared/types';

export type BadgeTone = 'green' | 'yellow' | 'grey' | 'orange';

/** The colored status badge of US-5.1. */
export function statusBadge(status: OrderStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'COMPLETED':
      return { label: 'Completed', tone: 'green' };
    case 'PENDING':
      return { label: 'Pending', tone: 'yellow' };
    case 'EXPIRED':
      return { label: 'Expired', tone: 'grey' };
    case 'NEEDS_FULFILLMENT':
      return { label: 'Needs fulfillment', tone: 'orange' };
    default: {
      const unknown: never = status;
      throw new Error(`unhandled order status: ${String(unknown)}`);
    }
  }
}

/**
 * Why an order has no Reveal Key button (edge case 6.4), or null when it
 * has one. The server refuses a reveal on these orders too.
 */
export function noKeysReason(status: OrderStatus): string | null {
  switch (status) {
    case 'COMPLETED':
      return null;
    case 'PENDING':
      return 'Waiting for your payment to be confirmed. Your keys appear here once it is.';
    case 'EXPIRED':
      return 'This payment was not completed, so no keys were delivered.';
    case 'NEEDS_FULFILLMENT':
      return "Payment received — we're preparing your keys by hand. They will appear here.";
    default: {
      const unknown: never = status;
      throw new Error(`unhandled order status: ${String(unknown)}`);
    }
  }
}

/**
 * Splits a code into blocks of 5 for reading (edge case 6.5). A code that
 * already has dashes or spaces is shown as it is. The clipboard always gets
 * the raw code.
 */
export function groupCode(code: string): string {
  if (code.length <= 5 || /[-\s]/.test(code)) return code;
  return code.match(/.{1,5}/g)?.join('-') ?? code;
}

/** What to tell the buyer when a reveal fails. */
export function revealErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'ORDER_NOT_COMPLETED':
        return "This order isn't completed yet, so its keys can't be shown.";
      case 'ORDER_NOT_FOUND':
        return "We couldn't find this order on your account.";
      case 'RATE_LIMITED':
        return "You've revealed a lot of keys in a short time. Wait a minute, then try again.";
      case NETWORK_ERROR:
      case TIMEOUT:
        return "We couldn't reach the server. Check your connection and try again.";
    }
  }
  return 'Something went wrong while revealing your key. Please try again.';
}

/** The order date as the list shows it, e.g. "12 Dec 2026". */
export function orderDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
