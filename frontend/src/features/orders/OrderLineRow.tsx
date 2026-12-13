import { useEffect, useRef, useState } from 'react';
import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import type { MessageKey } from '@/shared/i18n/en';
import { formatCents } from '@/shared/money/money';
import type { OrderId } from '@/shared/types';
import { revealKeys } from './api';
import { revealErrorMessage } from './display';
import { RevealedKeys } from './RevealedKeys';
import type { OrderLine, Reveal } from './types';

type RevealState = { kind: 'hidden' } | { kind: 'revealing' } | { kind: 'shown'; reveal: Reveal } | { kind: 'error'; message: MessageKey };

export interface OrderLineRowProps {
  orderId: OrderId;
  line: OrderLine;
  canReveal: boolean;
  meta?: string;
}

/**
 * One purchased line with its Reveal Key action (US-5.2). Reused on both
 * the Orders history page and the Keys Library page; clicking Reveal decrypts
 * the line's keys without caching plaintext.
 */
export function OrderLineRow({ orderId, line, canReveal, meta }: OrderLineRowProps) {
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
    revealKeys(orderId, line.id).then(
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
        <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <Link to={`/product/${line.product.slug}`} style={{ fontSize: 14, fontWeight: 800, lineHeight: '20px', color: 'var(--color-portal-text)', textDecoration: 'none' }}>
            {line.product.title}
          </Link>
          <span style={{ fontSize: 12, fontWeight: 600, lineHeight: '18px', color: 'var(--color-portal-muted)' }}>
            {line.product.platform} · {line.quantity} × {formatCents(line.unitPriceCents)}
          </span>
          {meta && <span style={{ fontSize: 12, fontWeight: 600, lineHeight: '18px', color: 'var(--color-portal-muted)' }}>{meta}</span>}
        </div>
      {canReveal ? (
        <button
          type="button"
          className="eneba-btn-primary"
          style={{ width: 140, height: 38, fontSize: 13 }}
          disabled={reveal.kind === 'revealing'}
          onClick={doReveal}
        >
          {t(reveal.kind === 'revealing' ? 'orders.revealing' : 'orders.reveal')}
        </button>
      ) : (
        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>
          {formatCents(line.unitPriceCents * line.quantity)}
        </span>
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
