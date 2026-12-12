import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '@/shared/i18n/i18n';
import type { MessageKey } from '@/shared/i18n/en';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';
import { centsToEuroInput, eurosToCents } from '@/shared/money/money';
import { ProductCard } from './ProductCard';
import {
  activeFilterCount,
  GENRES,
  genreLabel,
  effectiveSort,
  MAX_QUERY,
  parseStoreParams,
  PLATFORMS,
  PRODUCT_TYPES,
  REGIONS,
  SORTS,
  toApiParams,
  toggle,
  toStoreParams,
  type Sort,
  type StoreFilters,
} from './storeQuery';
import { useProductList } from './useProductList';

const inputStyle = { height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 10px', color: '#fff', fontSize: 13 } as const;

function Check({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onClick}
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
      <span style={{ fontWeight: checked ? 800 : 400 }}>{label}</span>
    </button>
  );
}

/** The translated label of an option id; an unknown id is shown as it is. */
function labelOf<Id extends string>(options: readonly { id: Id; label: MessageKey }[], id: string, t: (key: MessageKey) => string): string {
  const option = options.find((o) => o.id === id);
  return option ? t(option.label) : id;
}

/** Text and price boxes: typed freely, applied on Enter or the Apply button. */
function DraftFields({ filters, apply }: { filters: StoreFilters; apply: (patch: Partial<StoreFilters>) => void }) {
  const [q, setQ] = useState(filters.q);
  const { t } = useI18n();
  const [min, setMin] = useState(filters.minCents === null ? '' : centsToEuroInput(filters.minCents));
  const [max, setMax] = useState(filters.maxCents === null ? '' : centsToEuroInput(filters.maxCents));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply({ q: q.trim().slice(0, MAX_QUERY), minCents: eurosToCents(min), maxCents: eurosToCents(max) });
  };
  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, fontWeight: 800 }}>
        {t('store.search')}
        <input value={q} maxLength={MAX_QUERY} onChange={(e) => setQ(e.target.value)} placeholder={t('store.searchPlaceholder')} style={inputStyle} />
      </label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.price')}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input aria-label={t('store.minPrice')} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={t('store.min')} style={{ ...inputStyle, width: 80 }} />
          <span>–</span>
          <input aria-label={t('store.maxPrice')} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={t('store.max')} style={{ ...inputStyle, width: 80 }} />
        </div>
      </div>
      <button type="submit" className="eneba-btn-outline eneba-btn-outline--full" style={{ height: 36, fontSize: 13 }}>
        {t('store.apply')}
      </button>
    </form>
  );
}

/** /store (US-2.1–2.5): every filter, the search and the sort live in the URL. */
export function StoreCatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseStoreParams(searchParams), [searchParams]);
  const apiQuery = useMemo(() => toApiParams(filters), [filters]);
  const { state, loadMore, retry } = useProductList(apiQuery);
  const [sortOpen, setSortOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const { t } = useI18n();
  const sort = effectiveSort(filters);
  const sorts = filters.q ? SORTS : SORTS.filter((s) => s.id !== 'relevance');

  const apply = (patch: Partial<StoreFilters>) => setSearchParams(toStoreParams({ ...filters, ...patch }));
  const clearAll = () => setSearchParams(filters.q ? { q: filters.q } : {});
  const clearEverything = () => setSearchParams({});
  const chooseSort = (s: Sort) => {
    apply({ sort: s });
    setSortOpen(false);
  };
  const draftKey = `${filters.q}|${filters.minCents}|${filters.maxCents}`;

  const filterBody = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <DraftFields key={draftKey} filters={filters} apply={apply} />
      <Check checked={filters.inStock} label={t('store.inStockOnly')} onClick={() => apply({ inStock: !filters.inStock })} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.productType')}</span>
        {PRODUCT_TYPES.map((pt) => (
          <Check key={pt.id} checked={filters.types.includes(pt.id)} label={t(pt.label)} onClick={() => apply({ types: toggle(filters.types, pt.id) })} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.platform')}</span>
        {PLATFORMS.map((p) => (
          <Check key={p} checked={filters.platforms.includes(p)} label={p} onClick={() => apply({ platforms: toggle(filters.platforms, p) })} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.genre')}</span>
        {GENRES.map((g) => (
          <Check key={g.id} checked={filters.genres.includes(g.id)} label={t(g.label)} onClick={() => apply({ genres: toggle(filters.genres, g.id) })} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.region')}</span>
        {REGIONS.map((r) => (
          <Check key={r.id} checked={filters.regions.includes(r.id)} label={t(r.label)} onClick={() => apply({ regions: toggle(filters.regions, r.id) })} />
        ))}
      </div>
    </div>
  );

  const chips: { label: string; remove: () => void }[] = [
    ...(filters.q ? [{ label: `“${filters.q}”`, remove: () => apply({ q: '', sort: filters.sort === 'relevance' ? null : filters.sort }) }] : []),
    ...filters.types.map((type) => ({ label: labelOf(PRODUCT_TYPES, type, t), remove: () => apply({ types: toggle(filters.types, type) }) })),
    ...filters.platforms.map((p) => ({ label: p, remove: () => apply({ platforms: toggle(filters.platforms, p) }) })),
    ...filters.genres.map((g) => ({ label: genreLabel(g, t), remove: () => apply({ genres: toggle(filters.genres, g) }) })),
    ...filters.regions.map((r) => ({ label: labelOf(REGIONS, r, t), remove: () => apply({ regions: toggle(filters.regions, r) }) })),
    ...(filters.minCents !== null ? [{ label: t('store.chipFrom', { amount: centsToEuroInput(filters.minCents) }), remove: () => apply({ minCents: null }) }] : []),
    ...(filters.maxCents !== null ? [{ label: t('store.chipUpTo', { amount: centsToEuroInput(filters.maxCents) }), remove: () => apply({ maxCents: null }) }] : []),
    ...(filters.inStock ? [{ label: t('store.chipInStock'), remove: () => apply({ inStock: false }) }] : []),
  ];

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <section className="eneba-section" style={{ paddingTop: 28, paddingBottom: 48 }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{filters.q ? t('store.resultsFor', { q: filters.q }) : t('store.title')}</h1>

          <div className="eneba-mobile-only" style={{ gap: 10, width: '100%' }}>
            <button type="button" className="eneba-btn-outline" style={{ flex: 1, height: 44, fontSize: 13 }} onClick={() => setMobileFilterOpen(true)}>
              {t('store.sortAndFilter', { count: activeFilterCount(filters) })}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {chips.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={c.remove}
                  aria-label={t('store.removeFilter', { label: c.label })}
                  style={{ height: 30, padding: '0 10px', backgroundColor: 'var(--color-bg-tile)', border: '1px solid var(--color-yellow)', color: '#fff', fontSize: 12, fontWeight: 800 }}
                >
                  {c.label} ✕
                </button>
              ))}
              {chips.length > 0 && (
                <button type="button" onClick={clearEverything} style={{ background: 'transparent', border: 'none', color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800 }}>
                  {t('store.clearAll')}
                </button>
              )}
            </div>

            <div className="eneba-desktop-only" style={{ alignItems: 'center', gap: 14, position: 'relative' }}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen(!sortOpen)}
                style={{ height: 40, padding: '0 14px', backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <span>{t('store.sortBy', { label: labelOf(SORTS, sort, t) })}</span>
                <span>{sortOpen ? '▲' : '▼'}</span>
              </button>
              {sortOpen && (
                <div role="listbox" style={{ position: 'absolute', top: 44, right: 0, width: 230, backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', boxShadow: 'var(--shadow-dropdown)', zIndex: 50, display: 'flex', flexDirection: 'column' }}>
                  {sorts.map((opt) => {
                    const active = opt.id === sort;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => chooseSort(opt.id)}
                        style={{ padding: '10px 14px', backgroundColor: active ? 'var(--color-bg-selected)' : 'transparent', border: 'none', color: active ? 'var(--color-yellow)' : '#fff', fontSize: 13, fontWeight: active ? 800 : 600, textAlign: 'left' }}
                      >
                        {t(opt.label)}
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

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 20 }}>
              {state.status === 'loading' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }} aria-busy="true">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="eneba-skeleton-card" />
                  ))}
                </div>
              ) : state.status === 'error' ? (
                <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36, gap: 12 }}>
                  <span style={{ fontSize: 18, fontWeight: 800 }}>{t('store.loadFailed')}</span>
                  <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={retry}>
                    {t('common.tryAgain')}
                  </button>
                </div>
              ) : state.products.length === 0 ? (
                <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36, gap: 10 }} data-testid="no-results">
                  <span style={{ fontSize: 18, fontWeight: 800 }}>{t('store.noResults')}</span>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                    {t('store.noResultsHint')}
                  </span>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {activeFilterCount(filters) > 0 && (
                      <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={clearAll}>
                        {t('store.clearFilters')}
                      </button>
                    )}
                    <button type="button" className="eneba-btn-outline" style={{ width: 180, height: 40 }} onClick={clearEverything}>
                      {t('store.browseAll')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                    {state.products.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                  {state.hasMore && (
                    <button type="button" className="eneba-btn-outline" style={{ alignSelf: 'center', width: 200, height: 44 }} onClick={loadMore} disabled={state.loadingMore}>
                      {t(state.loadingMore ? 'common.loading' : state.moreFailed ? 'common.tryAgain' : 'store.loadMore')}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {mobileFilterOpen && (
        <div onClick={() => setMobileFilterOpen(false)} style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--color-bg-overlay)', zIndex: 105, display: 'flex' }}>
          <aside onClick={(e) => e.stopPropagation()} style={{ width: 300, height: '100%', backgroundColor: 'var(--color-bg-primary)', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
            <div style={{ height: 54, padding: '0 16px', borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>{t('store.sortAndFilterTitle')}</span>
              <button type="button" aria-label={t('common.close')} onClick={() => setMobileFilterOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.sort')}</span>
                {sorts.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => chooseSort(opt.id)}
                    style={{ background: 'transparent', border: 'none', color: sort === opt.id ? 'var(--color-yellow)' : '#fff', fontSize: 13, fontWeight: sort === opt.id ? 800 : 400, textAlign: 'left', padding: '4px 0' }}
                  >
                    {sort === opt.id ? '● ' : '○ '}
                    {t(opt.label)}
                  </button>
                ))}
              </div>
              {filterBody}
            </div>
          </aside>
        </div>
      )}

      <StoreFooterFull />
    </div>
  );
}
