import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { ProductType, SortOption } from '../types';
import { StoreHeader } from '../components/layout/Header';
import { StoreFooterFull } from '../components/layout/Footer';
import { ProductCard } from '../components/catalog/ProductCard';

const SORT_LABELS: { id: SortOption; label: string }[] = [
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'date-desc', label: 'Date: Newest First' },
  { id: 'date-asc', label: 'Date: Oldest First' },
  { id: 'popular', label: 'Popularity: Most popular' },
  { id: 'alpha-asc', label: 'Alphabet: A-Z' },
  { id: 'alpha-desc', label: 'Alphabet: Z-A' },
];

export function StoreCatalogPage() {
  const { products, isCatalogLoading } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const initialType = (searchParams.get('type') as ProductType | null) ?? null;
  const initialPlatform = searchParams.get('platform') ?? '';

  const [textQuery, setTextQuery] = useState(initialQuery);
  const [selectedTypes, setSelectedTypes] = useState<ProductType[]>(initialType ? [initialType] : []);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(initialPlatform ? [initialPlatform] : []);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [country, setCountry] = useState('Lithuania');
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [sortOpen, setSortOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const toggleType = (t: ProductType) => {
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const togglePlatform = (p: string) => {
    setSelectedPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const clearAll = () => {
    setTextQuery('');
    setSelectedTypes([]);
    setSelectedPlatforms([]);
    setMinPrice('');
    setMaxPrice('');
    setCountry('Lithuania');
    setSearchParams({});
  };

  const filtered = useMemo(() => {
    const min = minPrice ? Number(minPrice) : 0;
    const max = maxPrice ? Number(maxPrice) : Number.POSITIVE_INFINITY;
    const list = products.filter((p) => {
      if (textQuery.trim() && !p.title.toLowerCase().includes(textQuery.toLowerCase())) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(p.productType)) return false;
      if (selectedPlatforms.length > 0 && !selectedPlatforms.includes(p.platform)) return false;
      const reg = p.region.toUpperCase();
      if (country === 'Lithuania' && !reg.includes('LITHUANIA') && !reg.includes('GLOBAL')) return false;
      if (p.price < min || p.price > max) return false;
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'alpha-asc':
          return a.title.localeCompare(b.title);
        case 'alpha-desc':
          return b.title.localeCompare(a.title);
        case 'date-asc':
          return a.releaseDate.localeCompare(b.releaseDate);
        case 'date-desc':
          return b.releaseDate.localeCompare(a.releaseDate);
        default:
          return b.watchingCount - a.watchingCount;
      }
    });
    return sorted;
  }, [products, textQuery, selectedTypes, selectedPlatforms, minPrice, maxPrice, country, sortBy]);

  const filterBody = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Search</span>
        <input
          value={textQuery}
          onChange={(e) => setTextQuery(e.target.value)}
          placeholder="Filter by title..."
          style={{ height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 10px', color: '#fff', fontSize: 13 }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Price range (EUR)</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="0"
            style={{ width: 80, height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 8px', color: '#fff', fontSize: 13 }}
          />
          <span>-</span>
          <input
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="100"
            style={{ width: 80, height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 8px', color: '#fff', fontSize: 13 }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Region</span>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          style={{ height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', color: '#fff', padding: '0 8px', fontSize: 12 }}
        >
          <option value="Lithuania">Lithuania</option>
        </select>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Product type</span>
        {(
          [
            { id: 'game', label: 'Game' },
            { id: 'dlc', label: 'DLC / Subscriptions' },
            { id: 'giftcard', label: 'Gaming eCards' },
            { id: 'egift', label: 'eGift Cards' },
          ] as { id: ProductType; label: string }[]
        ).map((item) => {
          const checked = selectedTypes.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleType(item.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', color: '#fff', fontSize: 13, padding: '4px 0', textAlign: 'left' }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  backgroundColor: checked ? 'var(--color-yellow)' : 'transparent',
                  border: checked ? 'none' : '1px solid var(--color-border-muted)',
                  color: '#000',
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {checked ? '✓' : ''}
              </span>
              <span style={{ fontWeight: checked ? 800 : 400 }}>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Platform</span>
        {['Steam', 'Steam Gift Card', 'Windows Store', 'PSN', 'Xbox Live', 'Roblox'].map((plat) => {
          const checked = selectedPlatforms.includes(plat);
          return (
            <button
              key={plat}
              type="button"
              onClick={() => togglePlatform(plat)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', color: '#fff', fontSize: 13, padding: '4px 0', textAlign: 'left' }}
            >
              <span
                style={{
                  width: 16,
                  height: 16,
                  backgroundColor: checked ? 'var(--color-yellow)' : 'transparent',
                  border: checked ? 'none' : '1px solid var(--color-border-muted)',
                  color: '#000',
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {checked ? '✓' : ''}
              </span>
              <span style={{ fontWeight: checked ? 800 : 400 }}>{plat}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <section className="eneba-section" style={{ paddingTop: 28, paddingBottom: 48 }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>
            Games, Gift Cards, Top-Ups and more | Best Deals
          </h1>

          {/* Mobile Weft Action Row (2 equal 44px buttons) */}
          <div className="eneba-mobile-only" style={{ gap: 10, width: '100%' }}>
            <button
              type="button"
              className="eneba-btn-outline"
              style={{ flex: 1, height: 44, fontSize: 13 }}
              onClick={() => setMobileFilterOpen(true)}
            >
              Filters ({selectedTypes.length + selectedPlatforms.length})
            </button>
            <button
              type="button"
              className="eneba-btn-outline"
              style={{ flex: 1, height: 44, fontSize: 13 }}
              onClick={() => setMobileFilterOpen(true)}
            >
              {SORT_LABELS.find((s) => s.id === sortBy)?.label.split(':')[0]} ▼
            </button>
          </div>

          {/* Active Filter Chips Row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>

              {selectedTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  style={{ height: 30, padding: '0 10px', backgroundColor: 'var(--color-bg-tile)', border: '1px solid var(--color-yellow)', color: '#fff', fontSize: 12, fontWeight: 800 }}
                >
                  {t} ✕
                </button>
              ))}
              {selectedPlatforms.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePlatform(p)}
                  style={{ height: 30, padding: '0 10px', backgroundColor: 'var(--color-bg-tile)', border: '1px solid var(--color-yellow)', color: '#fff', fontSize: 12, fontWeight: 800 }}
                >
                  {p} ✕
                </button>
              ))}
              {(textQuery || selectedTypes.length > 0 || selectedPlatforms.length > 0 || minPrice || maxPrice) && (
                <button
                  type="button"
                  onClick={clearAll}
                  style={{ background: 'transparent', border: 'none', color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800 }}
                >
                  Clear all
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, position: 'relative' }}>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Results found: <strong>{filtered.length}</strong></span>
              <button
                type="button"
                onClick={() => setSortOpen(!sortOpen)}
                style={{
                  height: 40,
                  padding: '0 14px',
                  backgroundColor: 'var(--color-bg-card)',
                  border: '1px solid var(--color-border-subtle)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span>{SORT_LABELS.find((s) => s.id === sortBy)?.label}</span>
                <span>{sortOpen ? '▲' : '▼'}</span>
              </button>

              {sortOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 44,
                    right: 0,
                    width: 250,
                    backgroundColor: 'var(--color-bg-card)',
                    border: '1px solid var(--color-border-subtle)',
                    boxShadow: 'var(--shadow-dropdown)',
                    zIndex: 50,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  {SORT_LABELS.map((opt) => {
                    const active = opt.id === sortBy;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSortBy(opt.id);
                          setSortOpen(false);
                        }}
                        style={{
                          padding: '10px 14px',
                          backgroundColor: active ? 'var(--color-bg-selected)' : 'transparent',
                          border: 'none',
                          color: active ? 'var(--color-yellow)' : '#fff',
                          fontSize: 13,
                          fontWeight: active ? 800 : 600,
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 999,
                            border: active ? '4px solid var(--color-yellow)' : '2px solid var(--color-border-muted)',
                            flexShrink: 0,
                          }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
            <aside className="eneba-desktop-only eneba-panel" style={{ width: 250, flexShrink: 0, padding: 18 }}>
              {filterBody}
            </aside>

            <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              {isCatalogLoading ? (
                [1, 2, 3, 4, 5, 6].map((idx) => (
                  <div key={`store-sk-${idx}`} className="eneba-skeleton-card">
                    <div className="eneba-spinner" />
                  </div>
                ))
              ) : filtered.length === 0 ? (
                <div className="eneba-panel" style={{ width: '100%', alignItems: 'center', textAlign: 'center', padding: 36 }}>
                  <span style={{ fontSize: 18, fontWeight: 800 }}>No matching products found</span>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Try clearing one of your active filters.</span>
                  <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={clearAll}>
                    Clear filters
                  </button>
                </div>
              ) : (
                filtered.map((p) => <ProductCard key={p.id} product={p} />)
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Sort & Filter Slide-out Drawer */}
      {mobileFilterOpen && (
        <div
          onClick={() => setMobileFilterOpen(false)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--color-bg-overlay)', zIndex: 105, display: 'flex' }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{ width: 300, height: '100%', backgroundColor: 'var(--color-bg-primary)', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}
          >
            <div style={{ height: 54, padding: '0 16px', borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Sort and filter</span>
              <button type="button" onClick={() => setMobileFilterOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800 }}>Sort items</span>
                {SORT_LABELS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    style={{ background: 'transparent', border: 'none', color: sortBy === opt.id ? 'var(--color-yellow)' : '#fff', fontSize: 13, fontWeight: sortBy === opt.id ? 800 : 400, textAlign: 'left', padding: '4px 0' }}
                  >
                    {sortBy === opt.id ? '● ' : '○ '}{opt.label}
                  </button>
                ))}
              </div>
              {filterBody}
            </div>
            <div style={{ marginTop: 'auto', padding: 16, backgroundColor: 'var(--color-bg-section-alt)', borderTop: '1px solid var(--color-border-subtle)' }}>
              <button type="button" className="eneba-btn-primary" style={{ height: 44 }} onClick={() => setMobileFilterOpen(false)}>
                Show results ({filtered.length})
              </button>
            </div>
          </aside>
        </div>
      )}

      <StoreFooterFull />
    </div>
  );
}
