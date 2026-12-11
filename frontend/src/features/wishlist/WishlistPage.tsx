import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GENRES } from '../../shared/mocks/catalog';
import { useApp } from '../../shared/state/AppContext';
import { StoreHeader } from '../../shared/layout/Header';
import { StoreFooterFull } from '../../shared/layout/Footer';
import { ProductCard } from '../catalog/ProductCard';
import { GenreIcon, HeartIcon, SearchIcon, SettingsCogIcon } from '../../shared/ui/EnebaIcons';

type WishlistSort = 'recent' | 'price-asc' | 'price-desc' | 'discount';

export function WishlistPage() {
  const { products, wishlistIds, clearWishlist } = useApp();
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<WishlistSort>('recent');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const items = useMemo(() => {
    const base = products.filter(
      (p) => wishlistIds.includes(p.id) && p.title.toLowerCase().includes(filterText.toLowerCase())
    );
    if (sortBy === 'recent') return base;
    const copy = [...base];
    copy.sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      return (b.discountPct ?? 0) - (a.discountPct ?? 0);
    });
    return copy;
  }, [products, wishlistIds, filterText, sortBy]);

  const filterCount = filterText.trim() ? 1 : 0;

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      {/* Main Wishlist Section matching real Eneba / updated Weft layout */}
      <section className="eneba-section" style={{ paddingTop: 32, paddingBottom: 40, backgroundColor: 'var(--color-bg-primary)' }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          {/* Clean Page Title Row */}
          <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
            <h1 style={{ fontSize: 'var(--fs-26)', fontWeight: 800, margin: 0, color: 'var(--color-text)' }}>
              Wishlist
            </h1>
          </div>

          {/* Mobile Action Bar: Notification Settings + Results / Sort & Filter */}
          <div className="eneba-mobile-only" style={{ flexDirection: 'column', gap: 12, width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Link
                to="/settings"
                style={{
                  height: 36,
                  padding: '0 14px',
                  border: '1px solid rgba(255,255,255,0.45)',
                  backgroundColor: 'transparent',
                  color: 'var(--color-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 'var(--fs-13)',
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                <SettingsCogIcon size={16} />
                <span>Notification settings</span>
              </Link>
              {wishlistIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearWishlist}
                  style={{ background: 'transparent', border: '1px solid var(--color-border-subtle)', color: 'var(--color-text-secondary)', fontSize: 12, fontWeight: 800, padding: '6px 10px' }}
                >
                  Clear all
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ fontSize: 'var(--fs-13)', color: 'var(--color-text-secondary)' }}>
                Results found: <strong style={{ color: 'var(--color-text)' }}>{items.length}</strong>
              </span>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                style={{
                  height: 44,
                  padding: '0 var(--space-8)',
                  border: 'none',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--color-bg-section-alt)',
                  color: 'var(--color-text)',
                  fontSize: 'var(--fs-12)',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-4)',
                }}
              >
                <svg fill="none" viewBox="0 0 24 24" style={{ width: 14, height: 14 }}>
                  <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="8" cy="7" r="2" fill="currentColor" />
                  <circle cx="15" cy="12" r="2" fill="currentColor" />
                  <circle cx="10" cy="17" r="2" fill="currentColor" />
                </svg>
                <span>Sort and filter{filterCount > 0 ? ` (${filterCount})` : ''}</span>
              </button>
            </div>
          </div>

          {/* Desktop 2-Column Body: 220px Left Filter Card + Main Right Column */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 24, width: '100%' }}>
            <aside
              className="eneba-desktop-only"
              style={{
                width: 220,
                backgroundColor: 'var(--color-bg-tile)',
                padding: 'var(--space-8)',
                flexDirection: 'column',
                gap: 'var(--space-6)',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: 'var(--fs-13)', fontWeight: 800, color: 'var(--color-text)' }}>Product name</span>
              <div
                style={{
                  height: 38,
                  backgroundColor: 'var(--color-bg-primary)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  padding: '0 var(--space-5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Search wishlist"
                  style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: 'var(--fs-12)' }}
                />
                <SearchIcon size={16} style={{ color: 'var(--color-text)', flexShrink: 0 }} />
              </div>
            </aside>

            {/* Right Main Column */}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
              {/* Desktop Top Bar of Right Column: Notification settings + sort/clear controls */}
              <div className="eneba-desktop-only" style={{ alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: 12 }}>
                <Link
                  to="/settings"
                  style={{
                    height: 36,
                    padding: '0 14px',
                    border: '1px solid rgba(255,255,255,0.45)',
                    backgroundColor: 'transparent',
                    color: 'var(--color-text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 'var(--fs-13)',
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  <SettingsCogIcon size={16} />
                  <span>Notification settings</span>
                </Link>

                {items.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 'var(--fs-13)', color: 'var(--color-text-secondary)' }}>
                      Results found: <strong style={{ color: 'var(--color-text)' }}>{items.length}</strong>
                    </span>
                    <select
                      aria-label="Sort wishlist"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as WishlistSort)}
                      style={{ height: 34, padding: '0 10px', backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontSize: 12, fontWeight: 700 }}
                    >
                      <option value="recent">Sort by: Recently added</option>
                      <option value="price-asc">Sort by: Price Low to High</option>
                      <option value="price-desc">Sort by: Price High to Low</option>
                      <option value="discount">Sort by: Discount %</option>
                    </select>
                    <button
                      type="button"
                      onClick={clearWishlist}
                      style={{ background: 'transparent', border: '1px solid var(--color-border-subtle)', color: 'var(--color-text-secondary)', fontSize: 12, fontWeight: 800, padding: '6px 10px' }}
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>

              {items.length === 0 ? (
                <div style={{ flex: 1, padding: '36px 20px 52px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
                  <div
                    style={{
                      width: 66,
                      height: 86,
                      backgroundColor: 'var(--color-bg-tile)',
                      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingBottom: 10,
                      color: 'var(--color-text)',
                    }}
                  >
                    <HeartIcon size={28} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
                    <span style={{ fontSize: 'var(--fs-14)', color: 'var(--color-text-secondary)' }}>
                      You don’t have wishlisted products yet.
                    </span>
                    <span style={{ fontSize: 'var(--fs-15)', fontWeight: 800, color: 'var(--color-text)' }}>
                      Add products to Wishlist and they will appear here.
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', width: '100%' }}>
                  {items.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Categories Band matching real Eneba (same --color-bg-primary indigo canvas) */}
      <section className="eneba-section" style={{ paddingTop: 12, paddingBottom: 48, backgroundColor: 'var(--color-bg-primary)' }}>
        <div className="eneba-container">
          <div className="eneba-section-title-row">
            <h2 className="eneba-section-title" style={{ margin: 0 }}>Categories</h2>
          </div>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {GENRES.map((g) => (
              <Link
                key={g.id}
                to={`/store?type=game&q=${encodeURIComponent(g.label)}`}
                className="eneba-genre-tile"
                style={{ justifyContent: 'center', gap: 14 }}
              >
                <GenreIcon id={g.id} size={42} />
                <span style={{ fontSize: 13, fontWeight: 800, lineHeight: '14px' }}>{g.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Mobile Wishlist Sort & Filter Slide-Out Drawer */}
      {mobileFilterOpen && (
        <div
          onClick={() => setMobileFilterOpen(false)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--color-bg-overlay)', zIndex: 110, display: 'flex' }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{ width: 300, maxWidth: '100vw', height: '100%', backgroundColor: 'var(--color-bg-primary)', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}
          >
            <div style={{ height: 54, padding: '0 16px', borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Sort and filter</span>
              <button type="button" onClick={() => setMobileFilterOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 18 }}>
                ✕
              </button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 800 }}>
                Product name
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Search wishlist"
                  style={{ height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 10px', color: '#fff', fontSize: 13 }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 800 }}>
                Sort by
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as WishlistSort)}
                  style={{ height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', color: '#fff', padding: '0 8px', fontSize: 13 }}
                >
                  <option value="recent">Recently added</option>
                  <option value="price-asc">Price Low to High</option>
                  <option value="price-desc">Price High to Low</option>
                  <option value="discount">Discount %</option>
                </select>
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    setFilterText('');
                    setSortBy('recent');
                  }}
                  className="eneba-btn-outline"
                  style={{ flex: 1, height: 42 }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="eneba-btn-primary"
                  style={{ flex: 1, height: 42 }}
                >
                  Apply ({items.length})
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <StoreFooterFull />
    </div>
  );
}
