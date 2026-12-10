import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GENRES, HERO_SLIDES, QUICK_CATEGORIES } from '../data/catalog';
import { useApp } from '../context/AppContext';
import { StoreHeader } from '../components/layout/Header';
import { StoreFooterFull } from '../components/layout/Footer';
import { ProductCard } from '../components/catalog/ProductCard';
import { GenreIcon, InfoCircleIcon, QuickCategoryIcon } from '../components/icons/EnebaIcons';

export function HomePage() {
  const navigate = useNavigate();
  const { products, isCatalogLoading } = useApp();
  const [slideIdx, setSlideIdx] = useState(0);
  const qcatScrollRef = useRef<HTMLDivElement>(null);

  const activeSlide = HERO_SLIDES[slideIdx] ?? HERO_SLIDES[0];
  const sideSlides = HERO_SLIDES.map((s, idx) => ({ slide: s, idx })).filter((item) => item.idx !== slideIdx);

  const recommended = products.slice(0, 6);
  const topGames = products.filter((p) => p.productType === 'game').slice(0, 6);
  const egiftProducts = products.filter((p) => p.productType === 'egift' || p.productType === 'giftcard').slice(0, 6);

  const scrollQuickCats = (delta: number) => {
    qcatScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      {/* Desktop Hero Strip (exact 1440px x 288px Weft proportions: active 1008px + 3x 144px strips) */}
      <section style={{ width: '100%', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg-primary)' }}>
        <div
          className="eneba-desktop-only"
          style={{ width: '100%', maxWidth: 1440, margin: '0 auto', height: 288, overflow: 'hidden' }}
        >
          <button
            type="button"
            aria-label={activeSlide.title}
            onClick={() => navigate(`/store${activeSlide.targetQuery ? `?q=${activeSlide.targetQuery}` : ''}`)}
            style={{ flex: 1, height: 288, padding: 0, border: 'none', overflow: 'hidden', display: 'block', background: '#1a0640' }}
          >
            <img
              src={activeSlide.image}
              alt={activeSlide.title}
              style={{ width: '100%', height: 288, objectFit: 'cover', display: 'block' }}
            />
          </button>

          {sideSlides.map(({ slide, idx }) => (
            <button
              key={slide.id}
              type="button"
              aria-label={slide.title}
              onClick={() => setSlideIdx(idx)}
              style={{
                width: 144,
                height: 288,
                padding: 0,
                border: 'none',
                borderLeft: '1px solid rgba(255,255,255,0.08)',
                overflow: 'hidden',
                flexShrink: 0,
                display: 'block',
                background: '#1a0640',
              }}
            >
              <img
                src={slide.image}
                alt={slide.title}
                style={{ width: '100%', height: 288, objectFit: 'cover', display: 'block' }}
              />
            </button>
          ))}
        </div>

        {/* Mobile Hero Strip (exact 390px x 168px 4-panel banner strip matching HomeMobile.tsx) */}
        <div
          className="eneba-mobile-only"
          style={{ width: '100%', height: 168, overflow: 'hidden' }}
        >
          {HERO_SLIDES.map((s) => (
            <button
              key={`mob-${s.id}`}
              type="button"
              aria-label={s.title}
              onClick={() => navigate(`/store${s.targetQuery ? `?q=${s.targetQuery}` : ''}`)}
              style={{ flex: 1, height: 168, padding: 0, border: 'none', overflow: 'hidden', display: 'block', background: '#1a0640' }}
            >
              <img src={s.image} alt={s.title} style={{ width: '100%', height: 168, objectFit: 'cover', display: 'block' }} />
            </button>
          ))}
        </div>

        {/* Quick Categories Bar (Desktop: 1240px flanked by chevrons; Mobile: edge-to-edge scrollable) */}
        <div
          style={{
            width: '100%',
            maxWidth: 1240,
            marginLeft: 'auto',
            marginRight: 'auto',
            padding: '24px 20px 8px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <button
            type="button"
            aria-label="Scroll categories left"
            onClick={() => scrollQuickCats(-220)}
            className="eneba-icon-btn"
            style={{ width: 28, height: 28, color: 'var(--color-text-muted)', flexShrink: 0 }}
          >
            <svg fill="none" viewBox="0 0 16 16" style={{ width: 16, height: 16 }}>
              <path d="M10.5 3.5L5.5 8l5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div
            ref={qcatScrollRef}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flex: 1, overflowX: 'auto' }}
          >
            {QUICK_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="eneba-qcat-item"
                style={{ background: 'transparent', border: 'none', flexShrink: 0 }}
                onClick={() => {
                  if (cat.filterType) navigate(`/store?type=${cat.filterType}`);
                  else if (cat.platform) navigate(`/store?platform=${encodeURIComponent(cat.platform)}`);
                }}
              >
                <QuickCategoryIcon id={cat.id} size={28} />
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Scroll categories right"
            onClick={() => scrollQuickCats(220)}
            className="eneba-icon-btn"
            style={{ width: 28, height: 28, color: 'var(--color-text)', flexShrink: 0 }}
          >
            <svg fill="none" viewBox="0 0 16 16" style={{ width: 16, height: 16 }}>
              <path d="M5.5 3.5L10.5 8l-5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Mobile-only "Popular gift cards" 3-tile bar matching HomeMobile.tsx lines 300-316 */}
        <section
          className="eneba-mobile-only"
          style={{ width: '100%', padding: '16px 20px 20px 20px', flexDirection: 'column', gap: 12, backgroundColor: 'var(--color-bg-primary)' }}
        >
          <h2 style={{ fontSize: 'var(--fs-22)', fontWeight: 800, lineHeight: '26px', margin: 0, color: 'var(--color-text)' }}>
            Popular gift cards
          </h2>
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <Link
              to="/store?platform=PSN"
              style={{ flex: 1, height: 66, backgroundColor: '#0070d1', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textDecoration: 'none', color: '#fff', padding: 6 }}
            >
              <img src="/assets/047b9b21.png" alt="PSN" style={{ width: 22, height: 22, objectFit: 'contain' }} />
              <span style={{ fontSize: 'var(--fs-10)', fontWeight: 800 }}>PLAYSTATION</span>
            </Link>
            <Link
              to="/store?platform=Steam"
              style={{ flex: 1, height: 66, backgroundColor: '#1b2838', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textDecoration: 'none', color: '#fff', padding: 6 }}
            >
              <img src="/assets/838d4262.png" alt="Steam" style={{ width: 22, height: 22, objectFit: 'contain' }} />
              <span style={{ fontSize: 'var(--fs-10)', fontWeight: 800 }}>STEAM</span>
            </Link>
            <Link
              to="/store?platform=Xbox%20Live"
              style={{ flex: 1, height: 66, backgroundColor: '#107c10', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textDecoration: 'none', color: '#fff', padding: 6 }}
            >
              <img src="/assets/04600acc.png" alt="Xbox Live" style={{ width: 22, height: 22, objectFit: 'contain' }} />
              <span style={{ fontSize: 'var(--fs-10)', fontWeight: 800 }}>XBOX LIVE</span>
            </Link>
          </div>
        </section>
      </section>

      {/* Recommended Section */}
      <section className="eneba-section" style={{ paddingTop: 28 }}>
        <div className="eneba-container">
          {isCatalogLoading ? (
            <>
              <div style={{ marginBottom: 20 }}>
                <div className="eneba-skeleton-bar" />
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div key={idx} className="eneba-skeleton-card">
                    <div className="eneba-spinner" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="eneba-section-title-row">
                <h2 className="eneba-section-title" style={{ margin: 0 }}>Recommended for you</h2>
                <InfoCircleIcon size={18} style={{ color: 'var(--color-text-muted)' }} />
              </div>
              {recommended.length === 0 ? (
                <div className="eneba-panel" style={{ padding: 28, alignItems: 'flex-start' }}>
                  <span style={{ fontSize: 16, fontWeight: 800 }}>No products listed yet</span>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                    Products loaded from your PostgreSQL catalog via the Go API will appear here.
                  </span>
                  <Link to="/store" className="eneba-btn-outline" style={{ width: 'auto', padding: '0 20px', height: 38, fontSize: 13 }}>
                    Open Catalog
                  </Link>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    {recommended.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                    <Link to="/store" className="eneba-btn-outline">See all</Link>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      {/* Top Games Section */}
      <section className="eneba-section eneba-section--alt">
        <div className="eneba-container">
          {isCatalogLoading ? (
            <>
              <div style={{ marginBottom: 20 }}>
                <div className="eneba-skeleton-bar" style={{ width: 180 }} />
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div key={`top-sk-${idx}`} className="eneba-skeleton-card">
                    <div className="eneba-spinner" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="eneba-section-title-row">
                <h2 className="eneba-section-title" style={{ margin: 0 }}>Top games</h2>
                <InfoCircleIcon size={18} style={{ color: 'var(--color-text-muted)' }} />
              </div>
              {topGames.length === 0 ? (
                <div className="eneba-panel" style={{ padding: 28, alignItems: 'flex-start' }}>
                  <span style={{ fontSize: 16, fontWeight: 800 }}>No game keys published yet</span>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                    Add games to your backend catalog to feature top digital keys here.
                  </span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    {topGames.map((p) => (
                      <ProductCard key={`top-${p.id}`} product={p} />
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                    <Link to="/store?type=game" className="eneba-btn-outline">Show all</Link>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      {/* Gift Cards Section */}
      {egiftProducts.length > 0 && (
        <section className="eneba-section">
          <div className="eneba-container">
            <div className="eneba-section-title-row">
              <h2 className="eneba-section-title" style={{ margin: 0 }}>Gift Cards</h2>
              <InfoCircleIcon size={18} style={{ color: 'var(--color-text-muted)' }} />
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {egiftProducts.map((p) => (
                <ProductCard key={`gift-${p.id}`} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Categories / Genres Grid (Desktop: 7x 154x140 tiles with 20px gap filling 1200px) */}
      <section className="eneba-section">
        <div className="eneba-container">
          <div className="eneba-section-title-row">
            <h2 className="eneba-section-title" style={{ margin: 0 }}>Categories</h2>
          </div>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {GENRES.map((genre) => (
              <button
                key={genre.id}
                type="button"
                className="eneba-genre-tile"
                style={{ border: 'none', justifyContent: 'center', gap: 14 }}
                onClick={() => navigate(`/store?type=game&q=${encodeURIComponent(genre.label)}`)}
              >
                <GenreIcon id={genre.id} size={42} />
                <span style={{ fontSize: 13, fontWeight: 800, lineHeight: '14px' }}>{genre.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <StoreFooterFull />
    </div>
  );
}
