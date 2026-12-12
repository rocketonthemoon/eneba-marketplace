import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Link } from '@/shared/i18n/router';
import { useCartEditor } from '@/features/cart';
import { ApiError } from '@/shared/api/client';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';
import { getOrder } from './api';
import { keepPolling, paid, POLL_INTERVAL_MS, POLL_WINDOW_MS, viewFor, type View } from './confirmation';
import { takePendingOrder } from './pendingOrder';

const copy: Record<Exclude<View['kind'], 'manual'>, { title: string; text: string; tone: string }> = {
  loading: { title: 'Checking your payment…', text: 'One moment.', tone: 'var(--color-teal)' },
  success: { title: 'Payment successful', text: 'Your keys are ready.', tone: 'var(--color-teal-bright)' },
  processing: { title: 'Processing your payment…', text: 'This usually takes a few seconds. The page updates by itself.', tone: 'var(--color-teal)' },
  cancelled: { title: 'Payment cancelled', text: 'Your items are back in your cart.', tone: 'var(--color-yellow)' },
  expired: { title: 'Payment was not completed', text: 'Your keys have been released.', tone: 'var(--color-yellow)' },
  stillProcessing: {
    title: 'Still processing your payment',
    text: "We haven't heard back from the payment provider yet. Your order will appear in your orders as soon as it does.",
    tone: 'var(--color-yellow)',
  },
  notFound: { title: 'Order not found', text: "We couldn't find this order on your account.", tone: 'var(--color-danger-bright)' },
  unreachable: {
    title: "We couldn't load your order",
    text: 'Your payment may still have gone through. Check your orders in a moment.',
    tone: 'var(--color-danger-bright)',
  },
};

/**
 * /orders/:id/confirmation (orders.md §6, US-4.6): where the payment page
 * sends the buyer back. Polls the order every 2 s for up to 60 s.
 */
export function ConfirmationPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const cancelled = search.get('cancelled') === '1';
  const { clear } = useCartEditor();
  const [view, setView] = useState<View>({ kind: 'loading' });
  const cleared = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const started = Date.now();
    let timer: number | undefined;

    const poll = async () => {
      const timedOut = Date.now() - started >= POLL_WINDOW_MS;
      let next: View;
      try {
        const order = await getOrder(id, controller.signal);
        if (paid(order.status) && !cleared.current) {
          cleared.current = true;
          // The order this tab just paid for: the cart's job is done. An older
          // order's page leaves a newer cart alone.
          if (takePendingOrder(order.id)) clear();
        }
        next = viewFor(order.status, order.orderNumber, cancelled, timedOut);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 404) next = { kind: 'notFound' };
        else next = timedOut ? { kind: 'unreachable' } : { kind: 'loading' };
      }
      setView(next);
      if (keepPolling(next) && !timedOut) timer = window.setTimeout(poll, POLL_INTERVAL_MS);
    };
    void poll();

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id, cancelled, clear]);

  const { title, text, tone } =
    view.kind === 'manual'
      ? {
          title: 'Payment received',
          text: `We're preparing your keys by hand. They will appear in your orders; your order number is ${view.orderNumber}.`,
          tone: 'var(--color-yellow)',
        }
      : copy[view.kind];

  return (
    <CheckoutLayout step={3}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <div
          role="status"
          aria-live="polite"
          data-testid="confirmation"
          data-view={view.kind}
          style={{ backgroundColor: 'var(--color-bg-section-alt)', border: `1px solid ${tone}`, padding: 24, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{title}</h1>
          <span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>{text}</span>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {view.kind === 'success' && (
            <Link to="/orders" className="eneba-btn-primary" style={{ width: 220, height: 44 }}>View your keys</Link>
          )}
          {(view.kind === 'cancelled' || view.kind === 'expired') && (
            <Link to="/cart" className="eneba-btn-primary" style={{ width: 220, height: 44 }}>Back to cart</Link>
          )}
          {/* Always there, so a buyer whose network dropped can find the order (edge case 5.8). */}
          <Link to="/orders" className="eneba-btn-outline" style={{ width: 220, height: 44 }}>Check your orders</Link>
        </div>
      </div>
    </CheckoutLayout>
  );
}
