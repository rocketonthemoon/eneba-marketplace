// How orders and keys are shown (US-5.1–5.3, edge cases 6.4, 6.5). Pure
// functions, so the rules can be read and checked without a browser.

import { ApiError, NETWORK_ERROR, TIMEOUT } from '@/shared/api/client';
import type { MessageKey } from '@/shared/i18n/en';
import type { OrderStatus } from '@/shared/types';

export type BadgeTone = 'green' | 'yellow' | 'grey' | 'orange';

/** The colored status badge of US-5.1: its dictionary key and color. */
export function statusBadge(status: OrderStatus): { label: MessageKey; tone: BadgeTone } {
  switch (status) {
    case 'COMPLETED':
      return { label: 'orders.status.COMPLETED', tone: 'green' };
    case 'PENDING':
      return { label: 'orders.status.PENDING', tone: 'yellow' };
    case 'EXPIRED':
      return { label: 'orders.status.EXPIRED', tone: 'grey' };
    case 'NEEDS_FULFILLMENT':
      return { label: 'orders.status.NEEDS_FULFILLMENT', tone: 'orange' };
    default: {
      const unknown: never = status;
      throw new Error(`unhandled order status: ${String(unknown)}`);
    }
  }
}

/**
 * Why an order has no Reveal Key button (edge case 6.4), as a dictionary key,
 * or null when it has one. The server refuses a reveal on these orders too.
 */
export function noKeysReason(status: OrderStatus): MessageKey | null {
  switch (status) {
    case 'COMPLETED':
      return null;
    case 'PENDING':
    case 'EXPIRED':
    case 'NEEDS_FULFILLMENT':
      return `orders.noKeys.${status}`;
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

/** What to tell the buyer when a reveal fails: a dictionary key. */
export function revealErrorMessage(err: unknown): MessageKey {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'ORDER_NOT_COMPLETED':
        return 'orders.reveal.notCompleted';
      case 'ORDER_NOT_FOUND':
        return 'orders.reveal.notFound';
      case 'RATE_LIMITED':
        return 'orders.reveal.rateLimited';
      case NETWORK_ERROR:
      case TIMEOUT:
        return 'orders.reveal.network';
    }
  }
  return 'orders.reveal.failed';
}
