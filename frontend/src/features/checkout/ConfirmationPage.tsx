import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Link } from '@/shared/i18n/router';
import { useCartEditor } from '@/features/cart';
import { ApiError } from '@/shared/api/client';
import { useI18n } from '@/shared/i18n/i18n';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';
import { getOrder } from './api';
import { keepPolling, paid, POLL_INTERVAL_MS, POLL_WINDOW_MS, viewFor, type View } from './confirmation';
import { takePendingOrder } from './pendingOrder';

const tone: Record<View['kind'], string> = {
  loading: 'var(--color-teal)',
  success: 'var(--color-teal-bright)',
  processing: 'var(--color-teal)',
  cancelled: 'var(--color-yellow)',
  expired: 'var(--color-yellow)',
  stillProcessing: 'var(--color-yellow)',
  notFound: 'var(--color-danger-bright)',
  unreachable: 'var(--color-danger-bright)',
  manual: 'var(--color-yellow)',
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
  const [attempt, setAttempt] = useState(0);
  const cleared = useRef(false);
  const { t } = useI18n();

  useEffect(() => {
    cleared.current = false;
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
  }, [id, cancelled, clear, attempt]);

  // Every view has a title and a text in the dictionaries: confirm.<view>.title / .text.
  const title = t(`confirm.${view.kind}.title` as const);
  const text = view.kind === 'manual' ? t('confirm.manual.text', { orderNumber: view.orderNumber }) : t(`confirm.${view.kind}.text` as const);

  return (
    <CheckoutLayout step={3}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <div
          role="status"
          aria-live="polite"
          data-testid="confirmation"
          data-view={view.kind}
          style={{ backgroundColor: 'var(--color-bg-section-alt)', border: `1px solid ${tone[view.kind]}`, padding: 24, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{title}</h1>
          <span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>{text}</span>
        </div>

        <ConfirmationActions viewKind={view.kind} onRetry={() => { setView({ kind: 'loading' }); setAttempt((n) => n + 1); }} />
      </div>
    </CheckoutLayout>
  );
}

function ConfirmationActions({ viewKind, onRetry }: { viewKind: View['kind']; onRetry: () => void }) {
  const { t } = useI18n();
  const retryable = viewKind === 'stillProcessing' || viewKind === 'unreachable';
  const backCart = viewKind === 'cancelled' || viewKind === 'expired';
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {viewKind === 'success' && (
        <Link to="/keys" className="eneba-btn-primary" style={{ width: 220, height: 44 }}>{t('confirm.viewKeys')}</Link>
      )}
      {backCart && (
        <Link to="/cart" className="eneba-btn-primary" style={{ width: 220, height: 44 }}>{t('confirm.backToCart')}</Link>
      )}
      {retryable && (
        <button type="button" className="eneba-btn-primary" style={{ width: 220, height: 44 }} onClick={onRetry}>
          {t('common.tryAgain')}
        </button>
      )}
      {/* Always there, so a buyer whose network dropped can find the order (edge case 5.8). */}
      <Link to="/orders" className="eneba-btn-outline" style={{ width: 220, height: 44 }}>{t('confirm.checkOrders')}</Link>
    </div>
  );
}
