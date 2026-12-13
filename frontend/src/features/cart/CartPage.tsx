import { useState } from 'react';
import { Link, useNavigate } from '@/shared/i18n/router';
import type { CartLine } from '@/shared/cart/cart';
import { useI18n } from '@/shared/i18n/i18n';
import { pluralForm } from '@/shared/i18n/translate';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';
import { formatCents } from '@/shared/money/money';
import { useCartEditor } from './CartProvider';
import { lineStatus, MAX_QUANTITY, maxQuantity, totalCents, type LineStatus } from './rules';
import { useLatest, type Latest } from './useLatest';

const qtyButton = {
  width: 36,
  height: 36,
  backgroundColor: 'var(--color-bg-section-alt)',
  border: '1px solid var(--color-border-subtle)',
  color: '#fff',
  fontWeight: 800,
} as const;

/** The warning under a line that can't be bought as it is (US-4.2). */
export function StatusBadge({ status }: { status: LineStatus }) {
  const { t } = useI18n();
  if (status.kind === 'ok') return null;
  const text =
    status.kind === 'short'
      ? t('cart.onlyAvailable', { count: status.available })
      : t(status.kind === 'outOfStock' ? 'cart.outOfStockLine' : 'cart.goneLine');
  return (
    <span role="status" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-danger-bright)' }}>
      {text}
    </span>
  );
}

/** Each line's status once the latest catalog data is in; null while loading. */
export function statusesOf(lines: readonly CartLine[], latest: Latest): Map<string, LineStatus> | null {
  if (latest.status !== 'ready') return null;
  return new Map(lines.map((l) => [l.productId, lineStatus(l, latest.products.get(l.productId))]));
}

/** The /cart page (US-4.2): latest prices, stock warnings, quantities, total. */
export function CartPage() {
  const navigate = useNavigate();
  const { lines, count, setQuantity, remove } = useCartEditor();
  const [reload, setReload] = useState(0);
  const latest = useLatest(reload);
  const { lang, t } = useI18n();
  const statuses = statusesOf(lines, latest);
  const blocked = !statuses || [...statuses.values()].some((s) => s.kind !== 'ok');
  const keysLabel = t(`cart.keysCount.${pluralForm(lang, count)}` as const, { count });

  return (
    <CheckoutLayout step={1}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{t('cart.title', { count })}</h1>

        {lines.length === 0 ? (
          <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 40 }}>
            <span style={{ fontSize: 18, fontWeight: 800 }}>{t('cart.empty')}</span>
            <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{t('cart.emptyHint')}</span>
            <Link to="/store" className="eneba-btn-primary" style={{ width: 200, height: 44 }}>{t('cart.browseStore')}</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 'min(300px, 100%)', display: 'flex', flexDirection: 'column', gap: 12 }}>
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
              {lines.map((line) => {
                const status = statuses?.get(line.productId) ?? { kind: 'ok' };
                const available = latest.status === 'ready' ? latest.products.get(line.productId)?.availableCount : undefined;
                const max = maxQuantity(available);
                // At the stock cap, say why "+" stopped (US-4.1, edge case 4.1).
                const fewLeft = status.kind === 'ok' && available !== undefined && available < MAX_QUANTITY && line.quantity >= available;
                return (
                  <div
                    key={line.productId}
                    data-testid="cart-line"
                    style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', padding: 16, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}
                  >
                    <img src={line.coverUrl} alt={line.title} style={{ width: 64, height: 88, objectFit: 'cover' }} />
                    <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <Link to={`/product/${line.slug}`} style={{ fontSize: 14, fontWeight: 800, lineHeight: '20px', color: '#fff', textDecoration: 'none' }}>{line.title}</Link>
                      <span style={{ fontSize: 12, color: 'var(--color-teal)', fontWeight: 800 }}>{line.region} · {line.platform}</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('cart.each', { price: formatCents(line.unitPriceCents) })}</span>
                      <StatusBadge status={status} />
                      {fewLeft && (
                        <span role="status" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-yellow)' }}>
                          {t('cart.onlyLeftInline', { count: available })}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button type="button" aria-label={t('cart.oneFewer', { title: line.title })} disabled={line.quantity <= 1} onClick={() => setQuantity(line.productId, line.quantity - 1, available)} style={qtyButton}>-</button>
                      <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 800 }} aria-label={t('cart.quantity')}>{line.quantity}</span>
                      <button type="button" aria-label={t('cart.oneMore', { title: line.title })} disabled={line.quantity >= max} onClick={() => setQuantity(line.productId, line.quantity + 1, available)} style={qtyButton}>+</button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <span style={{ fontSize: 18, fontWeight: 800 }}>{formatCents(line.unitPriceCents * line.quantity)}</span>
                      <button type="button" onClick={() => remove(line.productId)} style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 12, fontWeight: 800, minHeight: 28, padding: '4px 6px' }}>{t('cart.remove')}</button>
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, backgroundColor: 'var(--color-bg-tile)', padding: 22, boxShadow: 'var(--shadow-tile)', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>{t('cart.summary')}</h2>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>{keysLabel}</span><span>{formatCents(totalCents(lines))}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{t('cart.total')}</span>
                <span style={{ fontSize: 24, fontWeight: 800 }}>{formatCents(totalCents(lines))}</span>
              </div>
              <button type="button" className="eneba-btn-primary" style={{ height: 44 }} disabled={blocked} onClick={() => navigate('/checkout')}>
                {t('cart.proceed')}
              </button>
              {statuses && blocked && (
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('cart.fixLines')}</span>
              )}
            </aside>
          </div>
        )}
      </div>
    </CheckoutLayout>
  );
}
