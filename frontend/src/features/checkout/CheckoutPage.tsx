import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from '@/shared/i18n/router';
import { StatusBadge, statusesOf, totalCents, useCartEditor, useLatest } from '@/features/cart';
import type { CartLine } from '@/shared/cart/cart';
import type { MessageKey } from '@/shared/i18n/en';
import { useI18n } from '@/shared/i18n/i18n';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';
import { formatCents } from '@/shared/money/money';
import { startCheckout } from './api';
import { cartSignature, forgetKey, keyFor } from './idempotency';
import { rememberPendingOrder } from './pendingOrder';
import { failureOutcome, GENERIC_FAILURE, needsNewKey, safeCheckoutUrl, type Outcome } from './outcome';

function requestCheckoutOutcome(lines: readonly CartLine[], signal: AbortSignal, onDone: (outcome: Outcome) => void): void {
  startCheckout(lines, keyFor(cartSignature(lines)), signal)
    .then((answer) => {
      if (signal.aborted) return;
      const url = safeCheckoutUrl(answer.checkoutUrl);
      onDone(url ? { kind: 'redirect', url, orderId: answer.orderId } : { kind: 'message', key: GENERIC_FAILURE });
    })
    .catch((err: unknown) => {
      if (signal.aborted) return;
      if (needsNewKey(err)) forgetKey();
      onDone(failureOutcome(err));
    });
}

type Notice = { key: MessageKey; link?: 'orders' } | null;

/**
 * The /checkout page (US-4.3): summary, the mandatory waiver, and "Pay now",
 * which creates the order and sends the buyer to the payment page.
 */
export function CheckoutPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { lines, applyPrices, removeMany } = useCartEditor();
  const [reload, setReload] = useState(0);
  const latest = useLatest(reload);
  const [waiver, setWaiver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [short, setShort] = useState<ReadonlyMap<string, number>>(new Map());
  const submittingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (lines.length === 0 && !submitting) return <Navigate to="/cart" replace />;

  const statuses = statusesOf(lines, latest);
  const blocked = !statuses || [...statuses.values()].some((s) => s.kind !== 'ok');
  const total = totalCents(lines);

  const apply = (outcome: Outcome) => {
    switch (outcome.kind) {
      case 'redirect':
        // A new purchase after this one gets a new key (orders.md §3).
        forgetKey();
        rememberPendingOrder(outcome.orderId);
        window.location.assign(outcome.url);
        return;
      case 'prices':
        applyPrices(outcome.prices);
        setNotice({ key: 'checkout.pricesChanged' });
        break;
      case 'stock':
        setShort(outcome.available);
        setReload((n) => n + 1);
        setNotice({ key: 'checkout.soldOut' });
        break;
      case 'gone':
        removeMany(outcome.productIds);
        setNotice({ key: 'checkout.removed' });
        break;
      case 'open':
        rememberPendingOrder(outcome.orderId);
        navigate(`/orders/${encodeURIComponent(outcome.orderId)}/confirmation`);
        return;
      case 'message':
        setNotice({ key: outcome.key, link: outcome.link });
        break;
    }
    submittingRef.current = false;
    setSubmitting(false);
  };

  const pay = () => {
    if (submittingRef.current || submitting) return;
    if (!waiver || blocked) return;
    submittingRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setSubmitting(true); // edge case 5.2: one click, one order
    setNotice(null);
    setShort(new Map());
    requestCheckoutOutcome(lines, controller.signal, apply);
  };

  return (
    <CheckoutLayout step={2}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{t('checkout.title')}</h1>

        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 'min(300px, 100%)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {notice && (
              <div className="eneba-panel" role="alert" style={{ borderColor: 'var(--color-yellow)', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 800 }}>{t(notice.key)}</span>
                {notice.link === 'orders' && (
                  <Link to="/orders" style={{ color: 'var(--color-teal-bright)', fontWeight: 800, fontSize: 13 }}>{t('checkout.goToOrders')}</Link>
                )}
              </div>
            )}
            {latest.status === 'loading' && (
              <div className="eneba-panel" role="status" aria-live="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: '12px 16px' }}>
                <div className="eneba-spinner eneba-spinner--sm" aria-hidden="true" />
                <span style={{ fontSize: 13 }}>{t('cart.checking')}</span>
              </div>
            )}
            {latest.status === 'error' && (
              <div className="eneba-panel" role="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 13 }}>{t('cart.checkFailed')}</span>
                <button type="button" className="eneba-btn-outline" style={{ width: 110, height: 36 }} onClick={() => setReload((n) => n + 1)}>
                  {t('common.tryAgain')}
                </button>
              </div>
            )}

            <div className="eneba-panel" style={{ gap: 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, margin: 0 }}>{t('checkout.yourOrder')}</h2>
              {lines.map((line) => {
                const status = statuses?.get(line.productId) ?? { kind: 'ok' };
                const left = short.get(line.productId);
                return (
                  <div key={line.productId} data-testid="checkout-line" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <img src={line.coverUrl} alt={line.title} style={{ width: 44, height: 60, objectFit: 'cover' }} />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 14, fontWeight: 800, lineHeight: '20px' }}>{line.title}</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                        {line.platform} · {line.quantity} × {formatCents(line.unitPriceCents)}
                      </span>
                      {left !== undefined && status.kind === 'ok' ? (
                        <span role="status" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-danger-bright)' }}>{t('cart.onlyAvailable', { count: left })}</span>
                      ) : (
                        <StatusBadge status={status} />
                      )}
                    </div>
                    <span style={{ fontSize: 15, fontWeight: 800 }}>{formatCents(line.unitPriceCents * line.quantity)}</span>
                  </div>
                );
              })}
              {statuses && blocked && (
                <Link to="/cart" style={{ color: 'var(--color-teal-bright)', fontWeight: 800, fontSize: 13 }}>{t('checkout.backToCart')}</Link>
              )}
            </div>

            <label className="eneba-panel" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={waiver}
                onChange={(e) => setWaiver(e.target.checked)}
                style={{ width: 24, height: 24, marginTop: 0, flexShrink: 0, accentColor: 'var(--color-yellow)' }}
                data-testid="waiver"
              />
              <span style={{ fontSize: 13, lineHeight: 1.5 }}>
                <strong>{t('checkout.waiverTitle')}</strong> {t('checkout.waiver')}
              </span>
            </label>
          </div>

          <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, backgroundColor: 'var(--color-bg-tile)', padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>{t('checkout.paySummary')}</h2>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 12 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>{t('cart.total')}</span>
              <span style={{ fontSize: 24, fontWeight: 800 }}>{formatCents(total)}</span>
            </div>
            <button type="button" className="eneba-btn-primary" style={{ height: 44 }} disabled={submitting || !waiver || blocked} onClick={pay}>
              {submitting ? t('checkout.redirecting') : t('checkout.payNow', { total: formatCents(total) })}
            </button>
            {!waiver && <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('checkout.acceptWaiver')}</span>}
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {t('checkout.payNote')}
            </span>
          </aside>
        </div>
      </div>
    </CheckoutLayout>
  );
}
