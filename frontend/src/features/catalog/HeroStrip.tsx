import { useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { formatCents } from '@/shared/money/money';
import { HERO_SIZE, heroSlides, nextSlides, slideAt, swipeStep, wrapIndex, type HeroSlide } from './heroSlides';
import { useProductList } from './useProductList';

const HERO_QUERY = new URLSearchParams({ sort: 'popular', per_page: String(HERO_SIZE) });

/**
 * The home page hero: the most-bought products (`sort=popular`). It can be
 * swiped: on phones one slide fills the width and the strip snaps from slide
 * to slide; on desktop the large slide can be dragged left or right.
 * While it loads a dark strip holds the space; on an error or an empty
 * catalogue it is left out, as the rows below show their own errors.
 */
export function HeroStrip() {
  const { state } = useProductList(HERO_QUERY);
  const slides = useMemo(() => (state.status === 'ready' ? heroSlides(state.products) : []), [state]);
  const { t } = useI18n();

  if (state.status === 'loading') {
    return (
      <div aria-busy="true" data-testid="hero-loading">
        <div className="eneba-desktop-only" style={{ maxWidth: 1440, margin: '0 auto', height: 288, background: '#1a0640' }} />
        <div className="eneba-mobile-only" style={{ height: 196, background: '#1a0640' }} />
      </div>
    );
  }
  if (slides.length === 0) return null;

  return (
    <section aria-label={t('hero.label')} aria-roledescription="carousel" data-testid="hero">
      <DesktopHero slides={slides} />
      <MobileHero slides={slides} />
    </section>
  );
}

/** The large slide plus a narrow strip for each other slide; drag the large one to change it. */
function DesktopHero({ slides }: { slides: HeroSlide[] }) {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const current = slides[wrapIndex(active, slides.length)];
  const others = nextSlides(active, slides.length).map((idx) => ({ slide: slides[idx], idx }));

  const onPointerDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!start.current) return;
    const step = swipeStep(e.clientX - start.current.x, e.clientY - start.current.y);
    start.current = null;
    if (step === 0) return;
    swiped.current = true;
    setActive((i) => wrapIndex(i + step, slides.length));
  };
  // A swipe ends with a click on the link under the pointer: that click must not open the product.
  const onClickCapture = (e: MouseEvent) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="eneba-desktop-only" style={{ width: '100%', maxWidth: 1440, margin: '0 auto', height: 288, overflow: 'hidden' }}>
      <div
        data-testid="hero-active"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (start.current = null)}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        style={{ flex: 1, height: 288, position: 'relative', touchAction: 'pan-y', userSelect: 'none' }}
      >
        <SlideCard slide={current} size="large" />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, display: 'flex', justifyContent: 'center' }}>
          <Dots count={slides.length} active={active} onPick={setActive} />
        </div>
      </div>
      {others.map(({ slide, idx }) => (
        <button
          key={slide.id}
          type="button"
          className="eneba-hero-thumb"
          aria-label={t('hero.show', { title: slide.title })}
          onClick={() => setActive(idx)}
        >
          <img src={slide.image} alt="" style={{ width: '100%', height: 288, objectFit: 'cover', display: 'block', opacity: 0.75 }} />
        </button>
      ))}
    </div>
  );
}

/** One slide per screen width; the browser's own scroll snapping does the swipe. Dots show and pick the slide. */
function MobileHero({ slides }: { slides: HeroSlide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const [active, setActive] = useState(0);

  const onScroll = () => {
    const el = track.current;
    if (el) setActive(slideAt(el.scrollLeft, el.clientWidth, slides.length));
  };
  const goTo = (idx: number) => {
    const el = track.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollTo({ left: idx * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="eneba-mobile-only" style={{ width: '100%', flexDirection: 'column' }}>
      <div
        ref={track}
        data-testid="hero-track"
        onScroll={onScroll}
        style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}
      >
        {slides.map((slide, idx) => (
          <div
            key={`mob-${slide.id}`}
            role="group"
            aria-roledescription="slide"
            aria-label={t('hero.slideOf', { n: idx + 1, total: slides.length })}
            style={{ flex: '0 0 100%', height: 176, scrollSnapAlign: 'start', scrollSnapStop: 'always' }}
          >
            <SlideCard slide={slide} size="small" />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 0' }}>
        <Dots count={slides.length} active={active} onPick={goTo} />
      </div>
    </div>
  );
}

/** One dot per slide; the current one is wider and yellow. */
function Dots({ count, active, onPick }: { count: number; active: number; onPick: (idx: number) => void }) {
  const { t } = useI18n();
  return (
    <div style={{ display: 'flex', gap: 2 }}>
      {Array.from({ length: count }, (_, idx) => (
        <button
          key={idx}
          type="button"
          aria-label={t('hero.goTo', { n: idx + 1 })}
          aria-current={idx === active ? 'true' : undefined}
          onClick={() => onPick(idx)}
          style={{
            minWidth: 24,
            minHeight: 24,
            padding: 0,
            border: 'none',
            background: 'transparent',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: idx === active ? 20 : 8,
              height: 8,
              borderRadius: 999,
              backgroundColor: idx === active ? 'var(--color-yellow)' : 'rgba(255,255,255,0.58)',
              transition: 'width 150ms ease',
            }}
          />
        </button>
      ))}
    </div>
  );
}

function SlideCard({ slide, size }: { slide: HeroSlide; size: 'large' | 'small' }) {
  const { t } = useI18n();
  const large = size === 'large';
  return (
    <Link
      to={slide.path}
      draggable={false}
      style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', display: 'block', background: '#1a0640', textDecoration: 'none' }}
    >
      {/* The cover, blurred, as the backdrop; then the cover itself with the title and price. */}
      <img
        src={slide.image}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.55)', transform: 'scale(1.15)' }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(90deg, rgba(16, 4, 43, 0.88) 0%, rgba(16, 4, 43, 0.64) 55%, rgba(16, 4, 43, 0.8) 100%)',
        }}
      />
      <div style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', gap: large ? 32 : 16, padding: large ? '0 56px' : '0 20px' }}>
        <img
          src={slide.image}
          alt={slide.title}
          draggable={false}
          style={{ height: large ? 232 : 136, aspectRatio: '3 / 4', objectFit: 'cover', boxShadow: '0 12px 32px rgba(0,0,0,0.45)', flexShrink: 0 }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: large ? 12 : 8, minWidth: 0 }}>
          <span style={{ alignSelf: 'flex-start', backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: large ? 11 : 10, fontWeight: 800, letterSpacing: '0.6px', padding: '4px 8px' }}>
            {t('hero.bestSeller')}
          </span>
          <span style={{ fontSize: large ? 30 : 18, lineHeight: large ? '38px' : '24px', fontWeight: 800, color: '#fff', overflowWrap: 'anywhere' }}>{slide.title}</span>
          <span style={{ fontSize: large ? 22 : 16, fontWeight: 800, color: '#fff' }}>{formatCents(slide.priceCents)}</span>
          {large && <span className="eneba-btn-primary" style={{ alignSelf: 'flex-start', width: 'auto', padding: '0 24px' }}>{t('hero.viewDeal')}</span>}
        </div>
      </div>
    </Link>
  );
}
