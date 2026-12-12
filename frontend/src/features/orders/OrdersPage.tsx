import { useEffect, useRef, useState } from 'react';
import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { formatDate, pluralForm } from '@/shared/i18n/translate';
import { PortalLayout } from '@/shared/layout/PortalLayout';
import { formatCents } from '@/shared/money/money';
import type { OrderStatus } from '@/shared/types';
import { getOrderDetail, listOrders, revealKeys } from './api';
import type { MessageKey } from '@/shared/i18n/en';
import { noKeysReason, revealErrorMessage, statusBadge, type BadgeTone } from './display';
import { RevealedKeys } from './RevealedKeys';
import type { OrderDetail, OrderLine, OrderSummary, Reveal } from './types';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; orders: OrderSummary[]; nextCursor: string | null; hasMore: boolean; more: 'idle' | 'loading' | 'error' };

const BADGE_COLORS: Record<BadgeTone, { bg: string; fg: string }> = {
  green: { bg: '#D1FAE5', fg: '#065F46' },
  yellow: { bg: '#FEF3C7', fg: '#92400E' },
  grey: { bg: '#E5E7EB', fg: '#374151' },
  orange: { bg: '#FFEDD5', fg: '#9A3412' },
};

const muted = { fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' } as const;
const outlineButton = {
  height: 34,
  padding: '0 14px',
  fontSize: 13,
  fontWeight: 800,
  border: '1px solid var(--color-portal-border)',
  backgroundColor: '#fff',
  color: 'var(--color-portal-text)',
  cursor: 'pointer',
} as const;

/** The /orders page (US-5.1): the buyer's orders, newest first. */
export function OrdersPage() {
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const { t } = useI18n();
  const [reload, setReload] = useState(0);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listOrders(null, controller.signal).then(
      (page) => setList({ kind: 'ready', orders: page.orders, nextCursor: page.nextCursor, hasMore: page.hasMore, more: 'idle' }),
      () => {
        if (!controller.signal.aborted) setList({ kind: 'error' });
      },
    );
    return () => {
      controller.abort();
      moreController.current?.abort();
    };
  }, [reload]);

  const retry = () => {
    setList({ kind: 'loading' });
    setReload((n) => n + 1);
  };

  const loadMore = () => {
    if (list.kind !== 'ready' || !list.nextCursor || list.more === 'loading') return;
    const controller = new AbortController();
    moreController.current = controller;
    setList({ ...list, more: 'loading' });
    listOrders(list.nextCursor, controller.signal).then(
      (page) =>
        setList((prev) =>
          prev.kind === 'ready'
            ? { kind: 'ready', orders: [...prev.orders, ...page.orders], nextCursor: page.nextCursor, hasMore: page.hasMore, more: 'idle' }
            : prev,
        ),
      () => {
        if (!controller.signal.aborted) setList((prev) => (prev.kind === 'ready' ? { ...prev, more: 'error' } : prev));
      },
    );
  };

  return (
    <PortalLayout breadcrumb={t('portal.orders')}>
      <div className="eneba-portal-card" style={{ padding: 20, marginBottom: 18 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-portal-text)', margin: 0 }}>{t('orders.title')}</h1>
        <div style={muted}>{t('orders.hint')}</div>
      </div>

      {list.kind === 'loading' && (
        <div className="eneba-portal-card" style={{ padding: 20 }} aria-busy="true">
          <span style={muted}>{t('orders.loading')}</span>
        </div>
      )}

      {list.kind === 'error' && (
        <div className="eneba-portal-card" role="alert" style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 14, color: 'var(--color-portal-text)' }}>{t('orders.loadFailed')}</span>
          <button type="button" style={outlineButton} onClick={retry}>{t('common.tryAgain')}</button>
        </div>
      )}

      {list.kind === 'ready' && list.orders.length === 0 && (
        <div className="eneba-portal-card" style={{ padding: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-portal-text)' }}>{t('orders.empty')}</span>
          <span style={muted}>{t('orders.emptyHint')}</span>
          <Link to="/store" className="eneba-btn-primary" style={{ width: 180, height: 40 }}>{t('wishlist.browse')}</Link>
        </div>
      )}

      {list.kind === 'ready' && list.orders.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {list.orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
          {list.hasMore && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <button type="button" style={outlineButton} disabled={list.more === 'loading'} onClick={loadMore}>
                {t(list.more === 'loading' ? 'common.loading' : 'orders.loadMore')}
              </button>
              {list.more === 'error' && <span role="alert" style={muted}>{t('orders.loadMoreFailed')}</span>}
            </div>
          )}
        </div>
      )}
    </PortalLayout>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  const { label, tone } = statusBadge(status);
  const colors = BADGE_COLORS[tone];
  return (
    <span data-testid="status-badge" style={{ backgroundColor: colors.bg, color: colors.fg, fontSize: 11, fontWeight: 800, padding: '4px 10px' }}>
      {t(label)}
    </span>
  );
}

type DetailState = { kind: 'closed' } | { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; order: OrderDetail };

/** One order; opening it loads its lines (US-5.1). */
function OrderCard({ order }: { order: OrderSummary }) {
  const [open, setOpen] = useState(false);
  const { lang, t } = useI18n();
  const [detail, setDetail] = useState<DetailState>({ kind: 'closed' });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const load = () => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setDetail({ kind: 'loading' });
    getOrderDetail(order.id, c.signal).then(
      (d) => setDetail({ kind: 'ready', order: d }),
      () => {
        if (!c.signal.aborted) setDetail({ kind: 'error' });
      },
    );
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (detail.kind === 'closed' || detail.kind === 'error')) load();
  };

  const keys = t(`orders.keys.${pluralForm(lang, order.itemCount)}` as const, { count: order.itemCount });
  return (
    <div className="eneba-portal-card" data-testid="order-card" style={{ padding: 18 }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
      >
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-portal-text)' }}>{t('orders.order', { number: order.orderNumber })}</span>
          <span style={muted}>
            {formatDate(order.createdAt, lang)} · {keys}
          </span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <StatusBadge status={order.status} />
          <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-portal-text)' }}>{formatCents(order.totalCents)}</span>
          <span aria-hidden="true" style={{ fontSize: 12, color: 'var(--color-portal-muted)' }}>{open ? '▲' : '▼'}</span>
        </span>
      </button>

      {open && (
        <div style={{ borderTop: '1px solid var(--color-portal-border)', marginTop: 14, paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {detail.kind === 'loading' && <span style={muted}>{t('orders.loadingOrder')}</span>}
          {detail.kind === 'error' && (
            <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 13, color: 'var(--color-portal-text)' }}>{t('orders.orderFailed')}</span>
              <button type="button" style={outlineButton} onClick={load}>{t('common.tryAgain')}</button>
            </div>
          )}
          {detail.kind === 'ready' && <OrderLines order={detail.order} />}
        </div>
      )}
    </div>
  );
}

function OrderLines({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const reason = noKeysReason(order.status);
  return (
    <>
      {reason && (
        <div data-testid="no-keys-reason" style={{ fontSize: 13, color: 'var(--color-portal-text)', backgroundColor: '#F9FAFB', border: '1px solid var(--color-portal-border)', padding: '10px 14px' }}>
          {t(reason)}
        </div>
      )}
      {order.items.map((line) => (
        <LineRow key={line.id} order={order} line={line} canReveal={order.status === 'COMPLETED'} />
      ))}
    </>
  );
}

type RevealState = { kind: 'hidden' } | { kind: 'revealing' } | { kind: 'shown'; reveal: Reveal } | { kind: 'error'; message: MessageKey };

/**
 * One line, with its Reveal Key button on a completed order (US-5.2). The
 * button stays after a reveal: clicking it again decrypts again.
 */
function LineRow({ order, line, canReveal }: { order: OrderDetail; line: OrderLine; canReveal: boolean }) {
  const [reveal, setReveal] = useState<RevealState>({ kind: 'hidden' });
  const { t } = useI18n();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const doReveal = () => {
    setReveal({ kind: 'revealing' });
    revealKeys(order.id, line.id).then(
      (r) => {
        if (mounted.current) setReveal({ kind: 'shown', reveal: r });
      },
      (err: unknown) => {
        if (mounted.current) setReveal({ kind: 'error', message: revealErrorMessage(err) });
      },
    );
  };

  return (
    <div data-testid="order-line" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <img src={line.product.coverUrl} alt={line.product.title} style={{ width: 48, height: 64, objectFit: 'cover' }} />
        <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Link to={`/product/${line.product.slug}`} style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)', textDecoration: 'none' }}>
            {line.product.title}
          </Link>
          <span style={muted}>
            {line.product.platform} · {line.quantity} × {formatCents(line.unitPriceCents)}
          </span>
        </div>
        {canReveal && (
          <button
            type="button"
            className="eneba-btn-primary"
            style={{ width: 140, height: 38, fontSize: 13 }}
            disabled={reveal.kind === 'revealing'}
            onClick={doReveal}
          >
            {t(reveal.kind === 'revealing' ? 'orders.revealing' : 'orders.reveal')}
          </button>
        )}
      </div>
      {reveal.kind === 'error' && (
        <span role="alert" style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#B91C1C' }}>
          {t(reveal.message)}
        </span>
      )}
      {reveal.kind === 'shown' && <RevealedKeys reveal={reveal.reveal} />}
    </div>
  );
}
