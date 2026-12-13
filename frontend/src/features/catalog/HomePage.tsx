import { useRef } from 'react';
import { Link, useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { nameOf } from '@/shared/i18n/named';
import { GENRES, QUICK_CATEGORIES } from './navigation';
import { HeroStrip } from './HeroStrip';
import { StoreHeader } from '../../shared/layout/Header';
import { StoreFooterFull } from '../../shared/layout/Footer';
import { ProductRow } from './ProductRow';
import { GenreIcon, QuickCategoryIcon } from '../../shared/ui/EnebaIcons';

function MobileGiftCardsStrip() {
  const { t } = useI18n();
  return (
    <section
      className="eneba-mobile-only"
      style={{ width: '100%', padding: '16px 20px 20px 20px', flexDirection: 'column', gap: 12, backgroundColor: 'var(--color-bg-primary)' }}
    >
      <h2 style={{ fontSize: 'var(--fs-22)', fontWeight: 800, lineHeight: '26px', margin: 0, color: 'var(--color-text)' }}>
        {t('home.popularGiftCards')}
      </h2>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        <Link
          to="/store?platform=PlayStation"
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
          to="/store?platform=Xbox"
          style={{ flex: 1, height: 66, backgroundColor: '#107c10', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textDecoration: 'none', color: '#fff', padding: 6 }}
        >
          <img src="/assets/04600acc.png" alt="Xbox Live" style={{ width: 22, height: 22, objectFit: 'contain' }} />
          <span style={{ fontSize: 'var(--fs-10)', fontWeight: 800 }}>XBOX LIVE</span>
        </Link>
      </div>
    </section>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const qcatScrollRef = useRef<HTMLDivElement>(null);

  const scrollQuickCats = (delta: number) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    qcatScrollRef.current?.scrollBy({ left: delta, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <main id="main-content" tabIndex={-1}>
        <h1 className="eneba-sr-only">{t('header.home')}</h1>

        {/* Hero (best sellers), then the quick categories */}
        <section style={{ width: '100%', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg-primary)' }}>
          <HeroStrip />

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
              aria-label={t('home.scrollLeft')}
              onClick={() => scrollQuickCats(-220)}
              className="eneba-icon-btn"
              style={{ width: 28, height: 28, color: 'var(--color-text-secondary)', flexShrink: 0 }}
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
                  onClick={() => navigate(cat.path)}
                >
                  <QuickCategoryIcon id={cat.id} size={28} />
                  <span>{nameOf(cat, t)}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label={t('home.scrollRight')}
              onClick={() => scrollQuickCats(220)}
              className="eneba-icon-btn"
              style={{ width: 28, height: 28, color: 'var(--color-text)', flexShrink: 0 }}
            >
              <svg fill="none" viewBox="0 0 16 16" style={{ width: 16, height: 16 }}>
                <path d="M5.5 3.5L10.5 8l-5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          <MobileGiftCardsStrip />
        </section>

      <ProductRow title="home.popularNow" query="sort=popular" seeAll="/store?sort=popular" />
      <ProductRow title="home.topGames" query="type=game&sort=popular" seeAll="/store?type=game&sort=popular" alt />
      <ProductRow title="home.giftCards" query="type=giftcard,egift" seeAll="/store?type=giftcard,egift" />

      {/* Categories / Genres Grid (Desktop: 7x 154x140 tiles with 20px gap filling 1200px) */}
      <section className="eneba-section">
        <div className="eneba-container">
          <div className="eneba-section-title-row">
            <h2 className="eneba-section-title" style={{ margin: 0 }}>{t('home.categories')}</h2>
          </div>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {GENRES.map((genre) => (
              <button
                key={genre.id}
                type="button"
                className="eneba-genre-tile"
                style={{ border: 'none', justifyContent: 'center', gap: 14 }}
                onClick={() => navigate(`/store?genre=${encodeURIComponent(genre.genre)}`)}
              >
                <GenreIcon id={genre.id} size={42} />
                <span style={{ fontSize: 13, fontWeight: 800, lineHeight: '14px' }}>{t(genre.label)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
      </main>

      <StoreFooterFull />
    </div>
  );
}
