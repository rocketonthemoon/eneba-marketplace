import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../../shared/state/AppContext';
import { StoreHeader } from '../../shared/layout/Header';
import { StoreFooterFull } from '../../shared/layout/Footer';
import { CartIcon, HeartIcon, InfoCircleIcon } from '../../shared/ui/EnebaIcons';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { products, wishlistIds, toggleWishlist, addToCart } = useApp();

  const product = products.find((p) => p.slug === slug);
  const [activeTab, setActiveTab] = useState<'description' | 'activation'>('description');

  if (!product) {
    return (
      <div className="eneba-page" style={{ minHeight: '100vh' }}>
        <StoreHeader />
        <section className="eneba-section" style={{ paddingTop: 48, paddingBottom: 64 }}>
          <div className="eneba-container">
            <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 42, gap: 14 }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Product not found</h1>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                This listing is unavailable or no products have been published in your catalog yet.
              </span>
              <Link to="/store" className="eneba-btn-primary" style={{ width: 200, height: 42 }}>
                Browse Store
              </Link>
            </div>
          </div>
        </section>
        <StoreFooterFull />
      </div>
    );
  }

  const featuredOffer = product.offers[0] ?? {
    id: 'default',
    sellerName: 'Verified Seller',
    rating: 5.0,
    price: product.price,
    originalPrice: product.originalPrice,
    cashbackPct: product.cashbackPct,
  };
  const wishlisted = wishlistIds.includes(product.id);

  const handleBuyNow = (offerId?: string) => {
    addToCart(product, offerId);
    navigate('/checkout');
  };

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <section className="eneba-section" style={{ paddingTop: 24, paddingBottom: 48 }}>
        <div className="eneba-container" style={{ gap: 22 }}>
          {/* Breadcrumbs */}
          <div style={{ display: 'flex', gap: 6, fontSize: 12, color: 'var(--color-text-secondary)', flexWrap: 'wrap' }}>
            <Link to="/" style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>Store</Link>
            <span>›</span>
            <Link to={`/store?type=${product.productType}`} style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>{product.platform}</Link>
            <span>›</span>
            <span style={{ color: '#fff', fontWeight: 800 }}>{product.title}</span>
          </div>

          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {/* Left Main Column */}
            <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                <img src={product.coverUrl} alt={product.title} style={{ width: 210, height: 290, objectFit: 'cover', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <span className="eneba-badge-deal">{product.cashbackPct > 0 ? `${product.cashbackPct}% Cashback deal` : 'Digital key'}</span>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id)}
                      style={{
                        height: 40,
                        padding: '0 12px',
                        backgroundColor: 'var(--color-bg-card)',
                        border: '1px solid var(--color-border-subtle)',
                        color: wishlisted ? 'var(--color-danger)' : '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      <HeartIcon size={16} filled={wishlisted} />
                      <span>{wishlisted ? 'Wishlisted' : 'Save'}</span>
                    </button>
                  </div>
                  <h1 style={{ fontSize: 26, fontWeight: 800, lineHeight: '32px', margin: 0 }}>{product.title}</h1>
                  <span style={{ fontSize: 12, color: 'var(--color-lime)', fontWeight: 800 }}>
                    ● {product.watchingCount} people watching this product
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, paddingTop: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: product.regionWarn ? 'var(--color-danger-bright)' : 'var(--color-teal)' }}>{product.region}</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Digital activation key</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 13, fontWeight: 800 }}>{product.platform}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('activation')}
                        style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800, textAlign: 'left' }}
                      >
                        Check activation guide
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 13, fontWeight: 800 }}>Instant delivery</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Online digital CD-KEY</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 13, fontWeight: 800 }}>Instant refunds</span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>On unviewed keys</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Important Notice */}
              <div style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-yellow)', padding: '14px 18px', display: 'flex', gap: 12, alignItems: 'center' }}>
                <InfoCircleIcon size={20} style={{ color: 'var(--color-yellow)' }} />
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                  <strong style={{ color: '#fff' }}>Important Notice:</strong> Verified {product.platform} account required in {product.region} region. No expiration date.
                </span>
              </div>

              {/* All Seller Offers */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>
                  Offers ({product.offers.length})
                </h2>
                {product.offers.map((offer) => (
                  <div key={offer.id} className="eneba-offer-row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 800 }}>{offer.sellerName} ✓</span>
                      <span style={{ fontSize: 12, color: 'var(--color-yellow)', fontWeight: 800 }}>
                        ★ {offer.rating.toFixed(2)} Superb rating {offer.note ? `· ${offer.note}` : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 20, fontWeight: 800 }}>€{offer.price.toFixed(2)}</div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-lime)' }}>{offer.cashbackPct}% Cashback</div>
                      </div>
                      <button
                        type="button"
                        className="eneba-btn-primary"
                        style={{ width: 112, height: 38, fontSize: 13 }}
                        onClick={() => handleBuyNow(offer.id)}
                      >
                        Buy now
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Product Details Tabs: Description vs Activation Guide + Other details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10 }}>
                <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Product Details</h2>
                <div style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)' }}>
                  <div style={{ height: 50, backgroundColor: 'var(--color-bg-section-alt)', display: 'flex', borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setActiveTab('description')}
                      style={{
                        padding: '0 24px',
                        border: 'none',
                        backgroundColor: activeTab === 'description' ? 'var(--color-bg-card)' : 'transparent',
                        color: activeTab === 'description' ? '#fff' : 'var(--color-text-secondary)',
                        fontSize: 14,
                        fontWeight: 800,
                      }}
                    >
                      Description
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('activation')}
                      style={{
                        padding: '0 24px',
                        border: 'none',
                        backgroundColor: activeTab === 'activation' ? 'var(--color-bg-card)' : 'transparent',
                        color: activeTab === 'activation' ? '#fff' : 'var(--color-text-secondary)',
                        fontSize: 14,
                        fontWeight: 800,
                      }}
                    >
                      Activation guide
                    </button>
                  </div>

                  <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {activeTab === 'description' ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: 'var(--color-yellow)', fontWeight: 800 }}>★★★★★</span>
                          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-yellow)' }}>5.00</span>
                          <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>/ 5 verified rating</span>
                        </div>
                        <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: 'var(--color-text-secondary)' }}>
                          {product.description}
                        </p>
                      </>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <span style={{ fontSize: 15, fontWeight: 800 }}>How to activate on {product.platform}:</span>
                        {product.activationSteps.map((step, i) => (
                          <div key={i} style={{ padding: 12, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                            <strong style={{ color: 'var(--color-yellow)' }}>{i + 1}.</strong> {step}
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', paddingTop: 14, borderTop: '1px solid var(--color-border-subtle)' }}>
                      <div><div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Release date</div><strong>{product.releaseDate}</strong></div>
                      <div><div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Publisher</div><strong>{product.publisher}</strong></div>
                      <div><div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Developer</div><strong>{product.developer}</strong></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Featured Offer Box */}
            <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="eneba-featured-box">
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-cashback)' }}>FEATURED OFFER</span>
                <div>
                  {featuredOffer.originalPrice && (
                    <div style={{ display: 'flex', gap: 6, fontSize: 12 }}>
                      <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)' }}>€{featuredOffer.originalPrice.toFixed(2)}</span>
                      <span style={{ color: 'var(--color-lime)', fontWeight: 800 }}>Best value</span>
                    </div>
                  )}
                  <div style={{ fontSize: 30, fontWeight: 800 }}>€{featuredOffer.price.toFixed(2)}</div>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-cashback)' }}>
                    {featuredOffer.cashbackPct}% Cashback · Promotion active
                  </span>
                </div>

                {product.soldOut ? (
                  <button type="button" disabled className="eneba-btn-primary eneba-btn-primary--muted" style={{ height: 42 }}>
                    Out of stock
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="eneba-btn-primary"
                      style={{ flex: 1, height: 42 }}
                      onClick={() => handleBuyNow(featuredOffer.id)}
                    >
                      Buy now
                    </button>
                    <button
                      type="button"
                      aria-label="Add featured to cart"
                      onClick={() => addToCart(product, featuredOffer.id)}
                      style={{ width: 46, height: 42, backgroundColor: 'var(--color-bg-card)', border: '1px solid #fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <CartIcon size={18} />
                    </button>
                  </div>
                )}
              </div>

              <div className="eneba-panel" style={{ padding: 18 }}>
                <span style={{ fontSize: 14, fontWeight: 800 }}>Safe Checkout</span>
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Stripe Cards · Eneba Wallet · Instant Digital Key</span>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <StoreFooterFull />
    </div>
  );
}
