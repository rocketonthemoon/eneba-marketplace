import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCents } from '@/shared/money/money';
import { HERO_SIZE, heroSlides, type HeroSlide } from './heroSlides';
import { useProductList } from './useProductList';

const HERO_QUERY = new URLSearchParams({ sort: 'popular', per_page: String(HERO_SIZE) });

/**
 * The home page hero: the most-bought products (`sort=popular`). While it
 * loads a dark strip holds the space; on an error or an empty catalogue it is
 * left out, as the rows below show their own errors.
 */
export function HeroStrip() {
  const { state } = useProductList(HERO_QUERY);
  const slides = useMemo(() => (state.status === 'ready' ? heroSlides(state.products) : []), [state]);
  const [active, setActive] = useState(0);

  if (state.status === 'loading') {
    return (
      <div aria-busy="true" data-testid="hero-loading">
        <div className="eneba-desktop-only" style={{ maxWidth: 1440, margin: '0 auto', height: 288, background: '#1a0640' }} />
        <div className="eneba-mobile-only" style={{ height: 168, background: '#1a0640' }} />
      </div>
    );
  }
  if (slides.length === 0) return null;

  const current = slides[Math.min(active, slides.length - 1)];
  const others = slides.map((slide, idx) => ({ slide, idx })).filter((item) => item.slide.id !== current.id);

  return (
    <section aria-label="Best sellers" data-testid="hero">
      <div className="eneba-desktop-only" style={{ width: '100%', maxWidth: 1440, margin: '0 auto', height: 288, overflow: 'hidden' }}>
        <ActiveSlide slide={current} />
        {others.map(({ slide, idx }) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Show ${slide.title}`}
            onClick={() => setActive(idx)}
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
              cursor: 'pointer',
            }}
          >
            <img src={slide.image} alt="" style={{ width: '100%', height: 288, objectFit: 'cover', display: 'block', opacity: 0.75 }} />
          </button>
        ))}
      </div>

      <div className="eneba-mobile-only" style={{ width: '100%', height: 168, overflow: 'hidden' }}>
        {slides.map((slide) => (
          <Link
            key={`mob-${slide.id}`}
            to={slide.path}
            aria-label={slide.title}
            style={{ flex: 1, height: 168, overflow: 'hidden', display: 'block', background: '#1a0640' }}
          >
            <img src={slide.image} alt="" style={{ width: '100%', height: 168, objectFit: 'cover', display: 'block' }} />
          </Link>
        ))}
      </div>
    </section>
  );
}

function ActiveSlide({ slide }: { slide: HeroSlide }) {
  return (
    <Link
      to={slide.path}
      data-testid="hero-active"
      style={{ flex: 1, height: 288, position: 'relative', overflow: 'hidden', display: 'block', background: '#1a0640', textDecoration: 'none' }}
    >
      {/* The cover, blurred, as the backdrop; then the cover itself with the title and price. */}
      <img
        src={slide.image}
        alt=""
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.55)', transform: 'scale(1.15)' }}
      />
      <div style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', gap: 32, padding: '0 56px' }}>
        <img src={slide.image} alt={slide.title} style={{ height: 232, aspectRatio: '3 / 4', objectFit: 'cover', boxShadow: '0 12px 32px rgba(0,0,0,0.45)', flexShrink: 0 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <span style={{ alignSelf: 'flex-start', backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: 11, fontWeight: 800, letterSpacing: '0.6px', padding: '4px 8px' }}>
            BEST SELLER
          </span>
          <span style={{ fontSize: 30, lineHeight: '36px', fontWeight: 800, color: '#fff', overflowWrap: 'anywhere' }}>{slide.title}</span>
          <span style={{ fontSize: 22, fontWeight: 800, color: '#fff' }}>{formatCents(slide.priceCents)}</span>
          <span className="eneba-btn-primary" style={{ alignSelf: 'flex-start', width: 'auto', padding: '0 24px' }}>View deal</span>
        </div>
      </div>
    </Link>
  );
}
