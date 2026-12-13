import { useState, type ReactNode } from 'react';
import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { discountPercent, formatCents } from '../money/money';
import { useSession } from '../session/session';
import { useCart } from '../cart/cart';
import type { ProductSummary } from '../types';
import { CartIcon } from './EnebaIcons';
import { SignInPrompt } from './SignInPrompt';

export type HeartSlot = (layout: 'desktop' | 'mobile') => ReactNode;

interface ProductCardViewProps {
  product: ProductSummary;
  large?: boolean;
  heart?: HeartSlot;
  outOfStock: boolean;
  discount: number | null;
  productHref: string;
  onAdd: () => void;
}

function DesktopProductCard({ product, large = false, heart, outOfStock, discount, productHref, onAdd }: ProductCardViewProps) {
  const { t } = useI18n();

  return (
    <article
      className={`eneba-desktop-only eneba-card ${large ? 'eneba-card--lg' : ''} ${outOfStock ? 'eneba-card--disabled' : ''}`}
      style={{ flexDirection: 'column' }}
      data-testid="product-card"
    >
      <div className={`eneba-card-media ${large ? 'eneba-card-media--lg' : ''}`}>
        <Link to={productHref} tabIndex={-1} aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }}>
          <img src={product.coverUrl} alt={product.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </Link>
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
              textTransform: 'uppercase',
              zIndex: 5,
            }}
          >
            {t('card.outOfStock')}
          </div>
        )}
      </div>

      <div className="eneba-card-drawer">
        <div className="eneba-card-platform">
          <span>{product.platform}</span>
        </div>

        <div className="eneba-card-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Link to={productHref} className="eneba-card-title eneba-card-stretched-link" style={{ display: 'block' }}>
              {product.title}
            </Link>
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

        <div className="eneba-card-hover-actions" style={{ position: 'relative', zIndex: 2 }}>
          <button type="button" className="eneba-btn-primary" style={{ height: 36, fontSize: 14 }} onClick={onAdd} disabled={outOfStock} aria-disabled={outOfStock}>
            {outOfStock ? t('card.outOfStock') : t('card.addToCart')}
          </button>
          <Link to={productHref} className="eneba-btn-outline eneba-btn-outline--full" style={{ height: 36, fontSize: 14 }}>
            {t('card.view')}
          </Link>
        </div>
      </div>
    </article>
  );
}

function MobileProductCard({ product, heart, outOfStock, discount, productHref, onAdd }: ProductCardViewProps) {
  const { t } = useI18n();

  return (
    <article className={`eneba-mobile-only eneba-card-mobile ${outOfStock ? 'eneba-card-mobile--disabled' : ''}`}>
      <div style={{ width: 82, height: 112, position: 'relative', flexShrink: 0, overflow: 'hidden' }}>
        <img src={product.coverUrl} alt={product.title} loading="lazy" style={{ width: 82, height: 112, objectFit: 'cover', display: 'block' }} />
      </div>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Link to={productHref} className="eneba-card-stretched-link" style={{ fontSize: 'var(--fs-12)', fontWeight: 800, lineHeight: '18px', color: 'var(--color-text)' }}>
            {product.title}
          </Link>
          <span className="eneba-card-region" style={{ lineHeight: '16px' }}>{product.platform} · {product.region}</span>
          {outOfStock && <span style={{ fontSize: 11, fontWeight: 800, lineHeight: '16px', color: 'var(--color-danger-bright)' }}>{t('card.outOfStock')}</span>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {discount !== null && product.originalPriceCents !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="eneba-card-from" style={{ textDecoration: 'line-through' }}>{formatCents(product.originalPriceCents)}</span>
              <span className="eneba-card-discount">-{discount}%</span>
            </div>
          )}
          <span style={{ fontSize: 'var(--fs-18)', fontWeight: 800, color: 'var(--color-text)' }}>{formatCents(product.priceCents)}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', flexShrink: 0, position: 'relative', zIndex: 2 }}>
        {heart?.('mobile')}
        <button
          type="button"
          aria-label={t('card.addToCart')}
          onClick={onAdd}
          disabled={outOfStock}
          style={{
            width: 48,
            height: 44,
            background: outOfStock ? 'var(--color-bg-tile)' : 'transparent',
            border: `1px solid ${outOfStock ? 'var(--color-border-subtle)' : 'var(--color-border-white)'}`,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: outOfStock ? 'not-allowed' : 'pointer',
          }}
        >
          <CartIcon size={16} />
        </button>
      </div>
    </article>
  );
}

/**
 * One product in a grid (US-2.1, US-3.3): cover, title, platform, region,
 * price and stock. Used by catalog and wishlist, so it lives in shared/; the
 * wishlist heart is passed in by the page (`heart`).
 */
export function ProductCard({ product, large = false, heart }: { product: ProductSummary; large?: boolean; heart?: HeartSlot }) {
  const { t } = useI18n();
  const { add: addToCart } = useCart();
  const { state } = useSession();
  const [prompt, setPrompt] = useState(false);
  const outOfStock = product.availableCount <= 0;
  const discount = discountPercent(product.priceCents, product.originalPriceCents);
  const productHref = `/product/${product.slug}`;
  const add = () => {
    if (state.status !== 'signedIn') setPrompt(true);
    else addToCart(product);
  };

  return (
    <>
      <DesktopProductCard product={product} large={large} heart={heart} outOfStock={outOfStock} discount={discount} productHref={productHref} onAdd={add} />
      <MobileProductCard product={product} heart={heart} outOfStock={outOfStock} discount={discount} productHref={productHref} onAdd={add} />
      {prompt && <SignInPrompt title={t('card.signInTitle')} message={t('card.signInMessage')} onClose={() => setPrompt(false)} />}
    </>
  );
}
