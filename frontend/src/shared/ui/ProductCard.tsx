import { useState, type ReactNode } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { discountPercent, formatCents } from '../money/money';
import { useSession } from '../session/session';
import { useCart } from '../cart/cart';
import type { ProductSummary } from '../types';
import { CartIcon } from './EnebaIcons';
import { SignInPrompt } from './SignInPrompt';

export type HeartSlot = (layout: 'desktop' | 'mobile') => ReactNode;

/**
 * One product in a grid (US-2.1, US-3.3): cover, title, platform, region,
 * price and stock. Used by catalog and wishlist, so it lives in shared/; the
 * wishlist heart is passed in by the page (`heart`).
 */
export function ProductCard({ product, large = false, heart }: { product: ProductSummary; large?: boolean; heart?: HeartSlot }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { add: addToCart } = useCart();
  const { state } = useSession();
  const [prompt, setPrompt] = useState(false);
  const outOfStock = product.availableCount <= 0;
  const discount = discountPercent(product.priceCents, product.originalPriceCents);
  const open = () => navigate(`/product/${product.slug}`);
  const add = () => {
    if (state.status !== 'signedIn') setPrompt(true);
    else addToCart(product);
  };

  return (
    <>
      {/* Desktop vertical card with the slide-up hover drawer */}
      <div
        className={`eneba-desktop-only eneba-card ${large ? 'eneba-card--lg' : ''} ${outOfStock ? 'eneba-card--disabled' : ''}`}
        style={{ cursor: 'pointer', flexDirection: 'column' }}
        onClick={open}
        data-testid="product-card"
      >
        <div className={`eneba-card-media ${large ? 'eneba-card-media--lg' : ''}`}>
          <img src={product.coverUrl} alt={product.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          {heart?.('desktop')}
          {outOfStock && (
            <div
              style={{
                position: 'absolute',
                top: 12,
                left: 0,
                backgroundColor: 'var(--color-bg-card)',
                border: '1px solid var(--color-danger)',
                color: 'var(--color-danger-bright)',
                padding: '4px 10px',
                fontSize: 10,
                fontWeight: 800,
                zIndex: 5,
              }}
            >
              OUT OF STOCK
            </div>
          )}
        </div>

        <div className="eneba-card-drawer">
          <div className="eneba-card-platform">
            <span>{product.platform}</span>
          </div>

          <div className="eneba-card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="eneba-card-title">{product.title}</span>
              <span className="eneba-card-region">{product.region}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 16 }}>
                {discount !== null && product.originalPriceCents !== null && (
                  <>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)', textDecoration: 'line-through' }}>{formatCents(product.originalPriceCents)}</span>
                    <span className="eneba-card-discount">-{discount}%</span>
                  </>
                )}
              </div>
              <div className="eneba-card-price-row">
                <span className="eneba-card-price">{formatCents(product.priceCents)}</span>
              </div>
            </div>
          </div>

          <div className="eneba-card-hover-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="eneba-btn-primary" style={{ height: 36, fontSize: 14 }} onClick={add} disabled={outOfStock} aria-disabled={outOfStock}>
              {outOfStock ? t('card.outOfStock') : t('card.addToCart')}
            </button>
            <button type="button" className="eneba-btn-outline eneba-btn-outline--full" style={{ height: 36, fontSize: 14 }} onClick={open}>
              {t('card.view')}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile horizontal card */}
      <div className="eneba-mobile-only eneba-card-mobile" style={{ cursor: 'pointer', opacity: outOfStock ? 0.65 : 1 }} onClick={open}>
        <div style={{ width: 82, height: 112, position: 'relative', flexShrink: 0, overflow: 'hidden' }}>
          <img src={product.coverUrl} alt={product.title} loading="lazy" style={{ width: 82, height: 112, objectFit: 'cover', display: 'block' }} />
        </div>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 'var(--fs-12)', fontWeight: 800, lineHeight: '16px', color: 'var(--color-text)' }}>{product.title}</span>
            <span className="eneba-card-region">{product.platform} · {product.region}</span>
            {outOfStock && <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-danger-bright)' }}>{t('card.outOfStock')}</span>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {discount !== null && product.originalPriceCents !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span className="eneba-card-from" style={{ textDecoration: 'line-through' }}>{formatCents(product.originalPriceCents)}</span>
                <span className="eneba-card-discount">-{discount}%</span>
              </div>
            )}
            <span style={{ fontSize: 'var(--fs-18)', fontWeight: 800, color: 'var(--color-text)' }}>{formatCents(product.priceCents)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
          {heart?.('mobile')}
          <button
            type="button"
            aria-label={t('card.addToCart')}
            onClick={add}
            disabled={outOfStock}
            style={{ width: 48, height: 30, background: 'transparent', border: '1px solid var(--color-border-white)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: outOfStock ? 0.4 : 1 }}
          >
            <CartIcon size={16} />
          </button>
        </div>
      </div>

      {prompt && <SignInPrompt title={t('card.signInTitle')} message={t('card.signInMessage')} onClose={() => setPrompt(false)} />}
    </>
  );
}
