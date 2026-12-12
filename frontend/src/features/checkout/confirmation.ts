// The confirmation page's states (orders.md §6, US-4.6). Pure.

import type { OrderStatus } from '@/shared/types';

/** Poll every 2 s for up to 60 s. */
export const POLL_INTERVAL_MS = 2000;
export const POLL_WINDOW_MS = 60_000;

export type View =
  | { kind: 'loading' }
  | { kind: 'success' }
  | { kind: 'processing' }
  | { kind: 'cancelled' }
  | { kind: 'expired' }
  | { kind: 'manual'; orderNumber: string }
  | { kind: 'stillProcessing' } // 60 s passed and still PENDING
  | { kind: 'notFound' }
  | { kind: 'unreachable' }; // no answer within the window

export function viewFor(status: OrderStatus, orderNumber: string, cancelled: boolean, timedOut: boolean): View {
  switch (status) {
    case 'COMPLETED':
      return { kind: 'success' };
    case 'EXPIRED':
      return { kind: 'expired' };
    case 'NEEDS_FULFILLMENT':
      return { kind: 'manual', orderNumber };
    case 'PENDING':
      if (cancelled) return { kind: 'cancelled' };
      return timedOut ? { kind: 'stillProcessing' } : { kind: 'processing' };
  }
}

/** Polling stops once the answer can't change by itself, or the window ends. */
export function keepPolling(view: View): boolean {
  return view.kind === 'loading' || view.kind === 'processing';
}

/** The order is paid: the cart's job is done. */
export function paid(status: OrderStatus): boolean {
  return status === 'COMPLETED' || status === 'NEEDS_FULFILLMENT';
}
