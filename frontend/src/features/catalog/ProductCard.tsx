import { useNavigate } from 'react-router-dom';
import { useApp } from '../../shared/state/AppContext';
import type { Product } from '../../shared/types';
import { CartIcon, CashbackPlusIcon, HeartIcon, InfoCircleIcon } from '../../shared/ui/EnebaIcons';

export function ProductCard({ product, large = false }: { product: Product; large?: boolean }) {
  const navigate = useNavigate();
  const { wishlistIds, toggleWishlist, addToCart } = useApp();
  const wishlisted = wishlistIds.includes(product.id);

  return (
    <>
      {/* Desktop Vertical Card (188x410 / 224x469) with Fixed-Height Slide-Up Hover */}
      <div
        className={`eneba-desktop-only eneba-card ${product.cashbackPct > 0 ? 'eneba-card--cashback' : ''} ${large ? 'eneba-card--lg' : ''} ${product.soldOut ? 'eneba-card--disabled' : ''}`}
        style={{ cursor: 'pointer', flexDirection: 'column' }}
        onClick={() => navigate(`/product/${product.slug}`)}
      >
        <div className={`eneba-card-media ${large ? 'eneba-card-media--lg' : ''}`}>
          <img
            src={product.coverUrl}
            alt={product.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />

          <button
            type="button"
            aria-label="Toggle wishlist"
            className="eneba-card-hover-corner"
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            style={{
              position: 'absolute',
              top: 0,
              right: 12,
              width: 34,
              height: 44,
              border: 'none',
              paddingBottom: 6,
              clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
              backgroundColor: wishlisted ? 'var(--color-danger)' : 'rgba(20, 12, 42, 0.52)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: wishlisted ? 1 : 0,
              transition: 'opacity 0.16s ease, background-color 0.16s ease',
              zIndex: 5,
            }}
          >
            <HeartIcon size={17} filled={wishlisted} />
          </button>

          {product.soldOut && (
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
              SOLD OUT
            </div>
          )}
        </div>

        <div className="eneba-card-drawer">
          {!product.soldOut && product.cashbackPct > 0 && (
            <div className="eneba-cashback-pill">
              <CashbackPlusIcon size={12} />
              <span>CASHBACK</span>
            </div>
          )}

          <div className="eneba-card-platform">
            <img src={product.platformIcon} alt={product.platform} style={{ width: 14, height: 14, objectFit: 'contain' }} />
            <span>{product.platform}</span>
          </div>

          <div className="eneba-card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="eneba-card-title">{product.title}</span>
              <span className={`eneba-card-region ${product.regionWarn ? 'eneba-card-region--warn' : ''}`}>
                {product.region}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="eneba-card-from">From</span>
                {product.originalPrice && (
                  <span style={{ fontSize: 11, color: 'var(--color-text-muted)', textDecoration: 'line-through' }}>
                    €{product.originalPrice.toFixed(2)}
                  </span>
                )}
                {product.discountPct && (
                  <span className="eneba-card-discount">-{product.discountPct}%</span>
                )}
              </div>
              <div className="eneba-card-price-row">
                <span className="eneba-card-price">€{product.price.toFixed(2)}</span>
                <InfoCircleIcon size={13} style={{ color: 'var(--color-text-muted)' }} />
              </div>
              <span className="eneba-card-cashback-text" style={{ minHeight: 16 }}>
                {product.cashbackAmt > 0 ? `Cashback: €${product.cashbackAmt.toFixed(2)}` : ''}
              </span>
            </div>
          </div>

          {!product.soldOut && (
            <div className="eneba-card-hover-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="eneba-btn-primary"
                style={{ height: 36, fontSize: 14 }}
                onClick={() => addToCart(product)}
              >
                Add to cart
              </button>
              <button
                type="button"
                className="eneba-btn-outline eneba-btn-outline--full"
                style={{ height: 36, fontSize: 14 }}
                onClick={() => navigate(`/product/${product.slug}`)}
              >
                View offers
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Horizontal Card (matching HomeMobile.tsx & StoreMobile.tsx 350px width) */}
      <div
        className={`eneba-mobile-only eneba-card-mobile ${product.cashbackPct > 0 ? 'eneba-card-mobile--cashback' : ''}`}
        style={{ cursor: 'pointer', opacity: product.soldOut ? 0.65 : 1 }}
        onClick={() => navigate(`/product/${product.slug}`)}
      >
        <div style={{ width: 82, height: 112, position: 'relative', flexShrink: 0, overflow: 'hidden' }}>
          <img src={product.coverUrl} alt={product.title} style={{ width: 82, height: 112, objectFit: 'cover', display: 'block' }} />
          <div className="eneba-card-platform" style={{ top: 'auto', bottom: 0, height: 22 }}>
            <img src={product.platformIcon} alt={product.platform} style={{ width: 12, height: 12, objectFit: 'contain' }} />
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 'var(--fs-12)', fontWeight: 800, lineHeight: '16px', color: 'var(--color-text)' }}>
              {product.title}
            </span>
            <span className={`eneba-card-region ${product.regionWarn ? 'eneba-card-region--warn' : ''}`}>
              {product.region}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {product.originalPrice && product.discountPct ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span className="eneba-card-from" style={{ textDecoration: 'line-through' }}>€{product.originalPrice.toFixed(2)}</span>
                <span className="eneba-card-discount">-{product.discountPct}%</span>
              </div>
            ) : (
              <span className="eneba-card-from">From</span>
            )}
            <span style={{ fontSize: 'var(--fs-18)', fontWeight: 800, color: 'var(--color-text)' }}>
              €{product.price.toFixed(2)}
            </span>
            {product.cashbackAmt > 0 && (
              <span className="eneba-card-cashback-text">Cashback: €{product.cashbackAmt.toFixed(2)}</span>
            )}
          </div>
        </div>

        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', flexShrink: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Toggle wishlist"
            onClick={() => toggleWishlist(product.id)}
            style={{ width: 28, height: 28, background: 'transparent', border: 'none', color: wishlisted ? 'var(--color-danger)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <HeartIcon size={18} filled={wishlisted} />
          </button>

          {!product.soldOut && product.cashbackPct > 0 && (
            <div style={{ width: 24, height: 24, backgroundColor: 'var(--color-cashback)', color: 'var(--color-text-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CashbackPlusIcon size={14} />
            </div>
          )}

          {!product.soldOut && (
            <button
              type="button"
              aria-label="Add to cart"
              onClick={() => addToCart(product)}
              style={{ width: 48, height: 30, background: 'transparent', border: '1px solid var(--color-border-white)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <CartIcon size={16} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
