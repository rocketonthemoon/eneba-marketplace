import { useEffect, useRef, useState } from 'react';
import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { formatDate } from '@/shared/i18n/translate';
import { PortalLayout } from '@/shared/layout/PortalLayout';
import type { OrderId } from '@/shared/types';
import { getOrderDetail, listOrders } from './api';
import { OrderLineRow } from './OrderLineRow';
import type { OrderDetail, OrderLine } from './types';

interface LibraryEntry {
  orderId: OrderId;
  orderNumber: string;
  createdAt: string;
  line: OrderLine;
}

type LibraryState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; entries: LibraryEntry[]; nextCursor: string | null; hasMore: boolean };

const muted = { fontSize: 12, fontWeight: 600, lineHeight: '18px', color: 'var(--color-portal-muted)' } as const;
const outlineButton = {
  height: 36,
  padding: '0 14px',
  fontSize: 13,
  fontWeight: 800,
  border: '1px solid var(--color-portal-border)',
  backgroundColor: '#fff',
  color: 'var(--color-portal-text)',
  cursor: 'pointer',
} as const;

function flattenCompletedEntries(details: OrderDetail[]): LibraryEntry[] {
  return details.flatMap((order) =>
    order.items.map((line) => ({
      orderId: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      line,
    })),
  );
}

async function fetchLibraryPage(
  cursor: string | null,
  signal: AbortSignal,
): Promise<{ entries: LibraryEntry[]; nextCursor: string | null; hasMore: boolean }> {
  const page = await listOrders(cursor, signal);
  const completed = page.orders.filter((o) => o.status === 'COMPLETED');
  const details = await Promise.all(completed.map((o) => getOrderDetail(o.id, signal)));
  return { entries: flattenCompletedEntries(details), nextCursor: page.nextCursor, hasMore: page.hasMore };
}

function LibraryCardList({ entries }: { entries: LibraryEntry[] }) {
  const { lang, t } = useI18n();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {entries.map((entry) => (
        <div key={`${entry.orderId}:${entry.line.id}`} className="eneba-portal-card" data-testid="library-entry" style={{ padding: 18 }}>
          <OrderLineRow
            orderId={entry.orderId}
            line={entry.line}
            canReveal
            meta={`${t('orders.order', { number: entry.orderNumber })} · ${formatDate(entry.createdAt, lang)}`}
          />
        </div>
      ))}
    </div>
  );
}

function KeysLibraryBody({
  state,
  loadingMore,
  onRetry,
  onLoadMore,
}: {
  state: LibraryState;
  loadingMore: boolean;
  onRetry: () => void;
  onLoadMore: () => void;
}) {
  const { t } = useI18n();

  if (state.kind === 'loading') {
    return (
      <div className="eneba-portal-card" style={{ padding: 20 }} aria-busy="true">
        <span style={muted}>{t('keys.loading')}</span>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="eneba-portal-card" role="alert" style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 14, color: 'var(--color-portal-text)' }}>{t('keys.loadFailed')}</span>
        <button type="button" style={outlineButton} onClick={onRetry}>{t('common.tryAgain')}</button>
      </div>
    );
  }

  if (state.entries.length === 0) {
    return (
      <div className="eneba-portal-card" style={{ padding: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-portal-text)', margin: 0 }}>{t('keys.empty')}</h2>
        <span style={muted}>{t('keys.emptyHint')}</span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/store" className="eneba-btn-primary" style={{ width: 180, height: 40 }}>{t('wishlist.browse')}</Link>
          <Link to="/orders" className="eneba-btn-outline" style={{ width: 160, height: 40, borderColor: 'var(--color-portal-border)', color: 'var(--color-portal-text)' }}>
            {t('portal.orders')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <LibraryCardList entries={state.entries} />
      {state.hasMore && (
        <button type="button" style={{ ...outlineButton, alignSelf: 'center' }} disabled={loadingMore} onClick={onLoadMore}>
          {t(loadingMore ? 'common.loading' : 'orders.loadMore')}
        </button>
      )}
    </div>
  );
}

/** Dedicated /keys page: shows owned keys from completed orders ready to reveal & copy. */
export function KeysLibraryPage() {
  const { t } = useI18n();
  const [state, setState] = useState<LibraryState>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchLibraryPage(null, controller.signal).then(
      (res) => setState({ kind: 'ready', ...res }),
      () => {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      },
    );
    return () => {
      controller.abort();
      moreController.current?.abort();
    };
  }, [reload]);

  const retry = () => {
    setState({ kind: 'loading' });
    setReload((n) => n + 1);
  };

  const loadMore = () => {
    if (loadingMore || state.kind !== 'ready') return;
    if (!state.nextCursor) return;
    const controller = new AbortController();
    moreController.current = controller;
    setLoadingMore(true);
    fetchLibraryPage(state.nextCursor, controller.signal)
      .then((res) => {
        setState((prev) =>
          prev.kind === 'ready'
            ? { kind: 'ready', entries: [...prev.entries, ...res.entries], nextCursor: res.nextCursor, hasMore: res.hasMore }
            : prev,
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMore(false);
      });
  };

  return (
    <PortalLayout breadcrumb={t('portal.keys')}>
      <div className="eneba-portal-card" style={{ padding: 20, marginBottom: 18, gap: 8 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-portal-text)', margin: 0 }}>{t('portal.keys')}</h1>
        <div style={muted}>{t('keys.hint')}</div>
      </div>
      <KeysLibraryBody state={state} loadingMore={loadingMore} onRetry={retry} onLoadMore={loadMore} />
    </PortalLayout>
  );
}
