import { useState } from 'react';
import { Link, Navigate, useNavigate } from '@/shared/i18n/router';
import { StatusBadge, statusesOf, totalCents, useCartEditor, useLatest } from '@/features/cart';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';
import { formatCents } from '@/shared/money/money';
import { startCheckout } from './api';
import { cartSignature, forgetKey, keyFor } from './idempotency';
import { rememberPendingOrder } from './pendingOrder';
import { failureOutcome, GENERIC_FAILURE, needsNewKey, safeCheckoutUrl, type Outcome } from './outcome';

/** The EU 14-day withdrawal waiver for digital content (US-4.3). */
export const WAIVER_TEXT =
  'I want my digital keys delivered right away. I understand that once I reveal a key, I lose my 14-day right of withdrawal (EU) for that key.';

type Notice = { text: string; link?: 'orders' } | null;

/**
 * The /checkout page (US-4.3): summary, the mandatory waiver, and "Pay now",
 * which creates the order and sends the buyer to the payment page.
 */
export function CheckoutPage() {
  const navigate = useNavigate();
  const { lines, applyPrices, removeMany } = useCartEditor();
  const [reload, setReload] = useState(0);
  const latest = useLatest(reload);
  const [waiver, setWaiver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [short, setShort] = useState<ReadonlyMap<string, number>>(new Map());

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
        setNotice({ text: 'Some prices changed. Check the new total, then press Pay now again.' });
        break;
      case 'stock':
        setShort(outcome.available);
        setReload((n) => n + 1);
        setNotice({ text: 'Some keys sold out while you were checking out. Update your cart to continue.' });
        break;
      case 'gone':
        removeMany(outcome.productIds);
        setNotice({ text: 'Some products are no longer available and were removed from your cart.' });
        break;
      case 'open':
        rememberPendingOrder(outcome.orderId);
        navigate(`/orders/${encodeURIComponent(outcome.orderId)}/confirmation`);
        return;
      case 'message':
        setNotice({ text: outcome.text, link: outcome.link });
        break;
    }
    setSubmitting(false);
  };

  const pay = () => {
    if (submitting || !waiver || blocked) return;
    setSubmitting(true); // edge case 5.2: one click, one order
    setNotice(null);
    setShort(new Map());
    startCheckout(lines, keyFor(cartSignature(lines)))
      .then((answer) => {
        const url = safeCheckoutUrl(answer.checkoutUrl);
        apply(url ? { kind: 'redirect', url, orderId: answer.orderId } : { kind: 'message', text: GENERIC_FAILURE });
      })
      .catch((err: unknown) => {
        if (needsNewKey(err)) forgetKey();
        apply(failureOutcome(err));
      });
  };

  return (
    <CheckoutLayout step={2}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Checkout</h1>

        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {notice && (
              <div className="eneba-panel" role="alert" style={{ borderColor: 'var(--color-yellow)', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 800 }}>{notice.text}</span>
                {notice.link === 'orders' && (
                  <Link to="/orders" style={{ color: 'var(--color-teal-bright)', fontWeight: 800, fontSize: 13 }}>Go to your orders</Link>
                )}
              </div>
            )}
            {latest.status === 'error' && (
              <div className="eneba-panel" role="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 13 }}>We couldn't check the latest prices and stock.</span>
                <button type="button" className="eneba-btn-outline" style={{ width: 110, height: 36 }} onClick={() => setReload((n) => n + 1)}>
                  Try again
                </button>
              </div>
            )}

            <div className="eneba-panel" style={{ gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Your order</span>
              {lines.map((line) => {
                const status = statuses?.get(line.productId) ?? { kind: 'ok' };
                const left = short.get(line.productId);
                return (
                  <div key={line.productId} data-testid="checkout-line" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <img src={line.coverUrl} alt={line.title} style={{ width: 44, height: 60, objectFit: 'cover' }} />
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 14, fontWeight: 800 }}>{line.title}</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                        {line.platform} · {line.quantity} × {formatCents(line.unitPriceCents)}
                      </span>
                      {left !== undefined && status.kind === 'ok' ? (
                        <span role="status" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-danger-bright)' }}>Only {left} available</span>
                      ) : (
                        <StatusBadge status={status} />
                      )}
                    </div>
                    <span style={{ fontSize: 15, fontWeight: 800 }}>{formatCents(line.unitPriceCents * line.quantity)}</span>
                  </div>
                );
              })}
              {statuses && blocked && (
                <Link to="/cart" style={{ color: 'var(--color-teal-bright)', fontWeight: 800, fontSize: 13 }}>Back to cart to fix the marked lines</Link>
              )}
            </div>

            <label className="eneba-panel" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={waiver}
                onChange={(e) => setWaiver(e.target.checked)}
                style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0 }}
                data-testid="waiver"
              />
              <span style={{ fontSize: 13, lineHeight: 1.5 }}>
                <strong>EU 14-day withdrawal waiver.</strong> {WAIVER_TEXT}
              </span>
            </label>
          </div>

          <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, backgroundColor: 'var(--color-bg-tile)', padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Payment summary</h2>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 12 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Total</span>
              <span style={{ fontSize: 24, fontWeight: 800 }}>{formatCents(total)}</span>
            </div>
            <button type="button" className="eneba-btn-primary" style={{ height: 44 }} disabled={submitting || !waiver || blocked} onClick={pay}>
              {submitting ? 'Taking you to payment…' : `Pay now ${formatCents(total)}`}
            </button>
            {!waiver && <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Accept the withdrawal waiver to pay.</span>}
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              You pay on the secure payment page. Your keys are held for 15 minutes.
            </span>
          </aside>
        </div>
      </div>
    </CheckoutLayout>
  );
}
