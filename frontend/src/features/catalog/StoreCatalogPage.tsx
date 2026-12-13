import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useI18n } from '@/shared/i18n/i18n';
import type { MessageKey } from '@/shared/i18n/en';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';
import { centsToEuroInput, eurosToCents } from '@/shared/money/money';
import { useBackdropClose, useDialogFocus } from '@/shared/ui/useDialogFocus';
import { useIsMobile } from '@/shared/ui/useIsMobile';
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
import { useProductList, type ListState } from './useProductList';

const inputStyle = { height: 38, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 10px', color: '#fff', fontSize: 13 } as const;

type TranslateFn = ReturnType<typeof useI18n>['t'];
type ApplyFilters = (patch: Partial<StoreFilters>) => void;
type SortOption = (typeof SORTS)[number];
type FilterChip = { label: string; remove: () => void };

function Check({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', color: '#fff', fontSize: 13, minHeight: 32, padding: '6px 0', textAlign: 'left' }}
    >
      <span
        style={{
          width: 18,
          height: 18,
          flexShrink: 0,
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

type PriceCheck =
  | { ok: true; minCents: number | null; maxCents: number | null }
  | { ok: false; error: 'store.priceInvalid' | 'store.priceOrder' };

function parseOptionalPrice(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  return eurosToCents(trimmed) ?? 'invalid';
}

function validatePriceRange(minRaw: string, maxRaw: string): PriceCheck {
  const minCents = parseOptionalPrice(minRaw);
  const maxCents = parseOptionalPrice(maxRaw);
  if (minCents === 'invalid') return { ok: false, error: 'store.priceInvalid' };
  if (maxCents === 'invalid') return { ok: false, error: 'store.priceInvalid' };
  if (minCents === null) return { ok: true, minCents: null, maxCents };
  if (maxCents === null) return { ok: true, minCents, maxCents: null };
  if (minCents > maxCents) return { ok: false, error: 'store.priceOrder' };
  return { ok: true, minCents, maxCents };
}

/** Text and price boxes: typed freely, applied on Enter or the Apply button. */
function DraftFields({ filters, apply }: { filters: StoreFilters; apply: ApplyFilters }) {
  const [q, setQ] = useState(filters.q);
  const { t } = useI18n();
  const [min, setMin] = useState(filters.minCents === null ? '' : centsToEuroInput(filters.minCents));
  const [max, setMax] = useState(filters.maxCents === null ? '' : centsToEuroInput(filters.maxCents));
  const [priceError, setPriceError] = useState<'store.priceInvalid' | 'store.priceOrder' | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = validatePriceRange(min, max);
    if (!check.ok) {
      setPriceError(check.error);
      return;
    }
    setPriceError(null);
    apply({ q: q.trim().slice(0, MAX_QUERY), minCents: check.minCents, maxCents: check.maxCents });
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
          <input
            aria-label={t('store.minPrice')}
            aria-invalid={priceError ? true : undefined}
            inputMode="decimal"
            value={min}
            onChange={(e) => {
              setMin(e.target.value);
              setPriceError(null);
            }}
            placeholder={t('store.min')}
            style={{ ...inputStyle, width: 80, borderColor: priceError ? 'var(--color-danger)' : undefined }}
          />
          <span>–</span>
          <input
            aria-label={t('store.maxPrice')}
            aria-invalid={priceError ? true : undefined}
            inputMode="decimal"
            value={max}
            onChange={(e) => {
              setMax(e.target.value);
              setPriceError(null);
            }}
            placeholder={t('store.max')}
            style={{ ...inputStyle, width: 80, borderColor: priceError ? 'var(--color-danger)' : undefined }}
          />
        </div>
        {priceError && (
          <div role="alert" style={{ fontSize: 12, fontWeight: 700, lineHeight: '18px', color: 'var(--color-danger-bright)' }}>
            {t(priceError)}
          </div>
        )}
      </div>
      <button type="submit" className="eneba-btn-outline eneba-btn-outline--full" style={{ height: 36, fontSize: 13 }}>
        {t('store.apply')}
      </button>
    </form>
  );
}

function buildQueryAndScalarChips(filters: StoreFilters, apply: ApplyFilters, t: TranslateFn): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.q) {
    chips.push({
      label: `“${filters.q}”`,
      remove: () => apply({ q: '', sort: filters.sort === 'relevance' ? null : filters.sort }),
    });
  }
  if (filters.minCents !== null) {
    chips.push({ label: t('store.chipFrom', { amount: centsToEuroInput(filters.minCents) }), remove: () => apply({ minCents: null }) });
  }
  if (filters.maxCents !== null) {
    chips.push({ label: t('store.chipUpTo', { amount: centsToEuroInput(filters.maxCents) }), remove: () => apply({ maxCents: null }) });
  }
  if (filters.inStock) {
    chips.push({ label: t('store.chipInStock'), remove: () => apply({ inStock: false }) });
  }
  return chips;
}

function buildFilterChips(filters: StoreFilters, apply: ApplyFilters, t: TranslateFn): FilterChip[] {
  const scalar = buildQueryAndScalarChips(filters, apply, t);
  const typeChips = filters.types.map((type) => ({
    label: labelOf(PRODUCT_TYPES, type, t),
    remove: () => apply({ types: toggle(filters.types, type) }),
  }));
  const platformChips = filters.platforms.map((p) => ({
    label: p,
    remove: () => apply({ platforms: toggle(filters.platforms, p) }),
  }));
  const genreChips = filters.genres.map((g) => ({
    label: genreLabel(g, t),
    remove: () => apply({ genres: toggle(filters.genres, g) }),
  }));
  const regionChips = filters.regions.map((r) => ({
    label: labelOf(REGIONS, r, t),
    remove: () => apply({ regions: toggle(filters.regions, r) }),
  }));
  return [...scalar.slice(0, filters.q ? 1 : 0), ...typeChips, ...platformChips, ...genreChips, ...regionChips, ...scalar.slice(filters.q ? 1 : 0)];
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <h2 style={{ fontSize: 13, fontWeight: 800, margin: 0 }}>{title}</h2>
      {children}
    </div>
  );
}

function FilterBody({ filters, apply }: { filters: StoreFilters; apply: ApplyFilters }) {
  const { t } = useI18n();
  const draftKey = `${filters.q}|${filters.minCents}|${filters.maxCents}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <DraftFields key={draftKey} filters={filters} apply={apply} />
      <Check checked={filters.inStock} label={t('store.inStockOnly')} onClick={() => apply({ inStock: !filters.inStock })} />
      <FilterGroup title={t('store.productType')}>
        {PRODUCT_TYPES.map((pt) => (
          <Check key={pt.id} checked={filters.types.includes(pt.id)} label={t(pt.label)} onClick={() => apply({ types: toggle(filters.types, pt.id) })} />
        ))}
      </FilterGroup>
      <FilterGroup title={t('store.platform')}>
        {PLATFORMS.map((p) => (
          <Check key={p} checked={filters.platforms.includes(p)} label={p} onClick={() => apply({ platforms: toggle(filters.platforms, p) })} />
        ))}
      </FilterGroup>
      <FilterGroup title={t('store.genre')}>
        {GENRES.map((g) => (
          <Check key={g.id} checked={filters.genres.includes(g.id)} label={t(g.label)} onClick={() => apply({ genres: toggle(filters.genres, g.id) })} />
        ))}
      </FilterGroup>
      <FilterGroup title={t('store.region')}>
        {REGIONS.map((r) => (
          <Check key={r.id} checked={filters.regions.includes(r.id)} label={t(r.label)} onClick={() => apply({ regions: toggle(filters.regions, r.id) })} />
        ))}
      </FilterGroup>
    </div>
  );
}

function FilterChipsBar({ chips, onClearAll }: { chips: FilterChip[]; onClearAll: () => void }) {
  const { t } = useI18n();

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {chips.map((c) => (
        <button
          key={c.label}
          type="button"
          onClick={c.remove}
          aria-label={t('store.removeFilter', { label: c.label })}
          style={{ minHeight: 32, padding: '4px 10px', backgroundColor: 'var(--color-bg-tile)', border: '1px solid var(--color-yellow)', color: '#fff', fontSize: 12, fontWeight: 800 }}
        >
          {c.label} ✕
        </button>
      ))}
      {chips.length > 0 && (
        <button type="button" onClick={onClearAll} style={{ background: 'transparent', border: 'none', color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800, minHeight: 32, padding: '4px 6px' }}>
          {t('store.clearAll')}
        </button>
      )}
    </div>
  );
}

function focusSiblingOption(container: HTMLElement, key: string): void {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="option"]'));
  if (buttons.length === 0) return;
  const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const delta = key === 'ArrowDown' ? 1 : -1;
  const nextIdx = (idx + delta + buttons.length) % buttons.length;
  buttons[nextIdx]?.focus();
}

function DesktopSortDropdown({ sort, sorts, onSelect }: { sort: Sort; sorts: readonly SortOption[]; onSelect: (s: Sort) => void }) {
  const { t } = useI18n();
  const [sortOpen, setSortOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: sortOpen, containerRef: menuRef, triggerRef, isModal: false, onClose: () => setSortOpen(false) });

  const handleSelect = (s: Sort) => {
    onSelect(s);
    setSortOpen(false);
  };

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    focusSiblingOption(e.currentTarget, e.key);
  };

  return (
    <div className="eneba-desktop-only" style={{ alignItems: 'center', gap: 14, position: 'relative' }}>
      <button
        ref={triggerRef}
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
        <div
          ref={menuRef}
          tabIndex={-1}
          role="listbox"
          onKeyDown={handleListKeyDown}
          style={{ position: 'absolute', top: 44, right: 0, width: 230, backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', boxShadow: 'var(--shadow-dropdown)', zIndex: 50, display: 'flex', flexDirection: 'column' }}
        >
          {sorts.map((opt) => {
            const active = opt.id === sort;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleSelect(opt.id)}
                style={{ padding: '10px 14px', backgroundColor: active ? 'var(--color-bg-selected)' : 'transparent', border: 'none', color: active ? 'var(--color-yellow)' : '#fff', fontSize: 13, fontWeight: active ? 800 : 600, textAlign: 'left' }}
              >
                {t(opt.label)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CatalogResultCallbacks {
  onRetry: () => void;
  onClearFilters: () => void;
  onClearAll: () => void;
  onLoadMore: () => void;
}

function CatalogResultsSection({ state, hasActiveFilters, callbacks }: { state: ListState; hasActiveFilters: boolean; callbacks: CatalogResultCallbacks }) {
  const { t } = useI18n();

  if (state.status === 'loading') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }} aria-busy="true">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="eneba-skeleton-card" />
        ))}
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36, gap: 12 }}>
        <span style={{ fontSize: 18, fontWeight: 800 }}>{t('store.loadFailed')}</span>
        <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={callbacks.onRetry}>
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  if (state.products.length === 0) {
    return (
      <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 36, gap: 10 }} data-testid="no-results">
        <span style={{ fontSize: 18, fontWeight: 800 }}>{t('store.noResults')}</span>
        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          {t('store.noResultsHint')}
        </span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {hasActiveFilters && (
            <button type="button" className="eneba-btn-primary" style={{ width: 160, height: 40 }} onClick={callbacks.onClearFilters}>
              {t('store.clearFilters')}
            </button>
          )}
          <button type="button" className="eneba-btn-outline" style={{ width: 180, height: 40 }} onClick={callbacks.onClearAll}>
            {t('store.browseAll')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        {state.products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {state.hasMore && (
        <button type="button" className="eneba-btn-outline" style={{ alignSelf: 'center', width: 200, height: 44 }} onClick={callbacks.onLoadMore} disabled={state.loadingMore}>
          {t(state.loadingMore ? 'common.loading' : state.moreFailed ? 'common.tryAgain' : 'store.loadMore')}
        </button>
      )}
    </>
  );
}

interface MobileDrawerProps {
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onClearAll: () => void;
  hasActiveFilters: boolean;
  sorting: { sort: Sort; sorts: readonly SortOption[]; onSelect: (s: Sort) => void };
  filtering: { filters: StoreFilters; apply: ApplyFilters };
}

function MobileFilterDrawer({ triggerRef, onClose, onClearAll, hasActiveFilters, sorting, filtering }: MobileDrawerProps) {
  const { t } = useI18n();
  const asideRef = useRef<HTMLElement>(null);
  const backdrop = useBackdropClose(onClose);
  useDialogFocus({ open: true, containerRef: asideRef, triggerRef, isModal: true, onClose });

  return (
    <div {...backdrop} style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--color-bg-overlay)', zIndex: 105, display: 'flex' }}>
      <aside
        ref={asideRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t('store.sortAndFilterTitle')}
        style={{ width: 300, maxWidth: '100vw', height: '100%', backgroundColor: 'var(--color-bg-primary)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <div style={{ height: 54, flexShrink: 0, padding: '0 12px 0 16px', borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 15, fontWeight: 800 }}>{t('store.sortAndFilterTitle')}</span>
          <button type="button" aria-label={t('common.close')} onClick={onClose} style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', fontSize: 18 }}>✕</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>{t('store.sort')}</span>
            {sorting.sorts.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => sorting.onSelect(opt.id)}
                style={{ background: 'transparent', border: 'none', color: sorting.sort === opt.id ? 'var(--color-yellow)' : '#fff', fontSize: 13, fontWeight: sorting.sort === opt.id ? 800 : 400, textAlign: 'left', minHeight: 40, padding: '6px 0' }}
              >
                {sorting.sort === opt.id ? '● ' : '○ '}
                {t(opt.label)}
              </button>
            ))}
          </div>
          <FilterBody filters={filtering.filters} apply={filtering.apply} />
        </div>
        <div style={{ flexShrink: 0, padding: '12px 16px', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', gap: 8 }}>
          {hasActiveFilters && (
            <button
              type="button"
              className="eneba-btn-outline"
              style={{ flex: 1, height: 40, fontSize: 13 }}
              onClick={() => {
                onClearAll();
                onClose();
              }}
            >
              {t('store.clearAll')}
            </button>
          )}
          <button type="button" className="eneba-btn-primary" style={{ flex: 1, height: 40, fontSize: 13 }} onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </aside>
    </div>
  );
}

function MobileStoreSearch({ query, onSearch }: { query: string; onSearch: (q: string) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(query);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(draft.trim().slice(0, MAX_QUERY));
  };
  return (
    <form role="search" onSubmit={submit} className="eneba-mobile-only" style={{ gap: 8, width: '100%' }}>
      <input
        aria-label={t('search.label')}
        value={draft}
        maxLength={MAX_QUERY}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('store.searchPlaceholder')}
        style={{ ...inputStyle, flex: 1, minWidth: 0, height: 44 }}
      />
      <button type="submit" className="eneba-btn-primary" style={{ width: 'auto', minWidth: 84, height: 44, padding: '0 14px', fontSize: 13 }}>
        {t('store.search')}
      </button>
    </form>
  );
}

/** /store (US-2.1–2.5): every filter, the search and the sort live in the URL. */
export function StoreCatalogPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseStoreParams(searchParams), [searchParams]);
  const apiQuery = useMemo(() => toApiParams(filters), [filters]);
  const { state, loadMore, retry } = useProductList(apiQuery);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const mobileFilterBtnRef = useRef<HTMLButtonElement>(null);
  const isMobile = useIsMobile();
  const { t } = useI18n();
  const sort = effectiveSort(filters);
  const sorts = filters.q ? SORTS : SORTS.filter((s) => s.id !== 'relevance');

  useEffect(() => {
    setMobileFilterOpen(false);
  }, [location.pathname, isMobile]);

  const apply: ApplyFilters = (patch) => {
    const next = { ...filters, ...patch };
    if (!next.q && next.sort === 'relevance') next.sort = 'newest';
    setSearchParams(toStoreParams(next));
  };
  const clearAll = () => setSearchParams(filters.q ? { q: filters.q } : {});
  const clearEverything = () => setSearchParams({});
  const chooseSort = (s: Sort) => apply({ sort: s });
  const filterCount = activeFilterCount(filters);
  const chips = buildFilterChips(filters, apply, t);

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <main id="main-content" tabIndex={-1} className="eneba-section" style={{ paddingTop: 28, paddingBottom: 48 }}>
        <div className="eneba-container" style={{ gap: 20 }}>
          <h1 style={{ fontSize: 'clamp(22px, 4vw, 26px)', fontWeight: 800, lineHeight: 1.28, margin: 0, overflowWrap: 'anywhere' }}>{filters.q ? t('store.resultsFor', { q: filters.q }) : t('store.title')}</h1>

          <MobileStoreSearch key={filters.q} query={filters.q} onSearch={(q) => apply({ q })} />

          <div className="eneba-mobile-only" style={{ gap: 10, width: '100%' }}>
            <button ref={mobileFilterBtnRef} type="button" className="eneba-btn-outline" style={{ flex: 1, height: 44, fontSize: 13 }} onClick={() => setMobileFilterOpen(true)}>
              {t('store.sortAndFilter', { count: filterCount })}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <FilterChipsBar chips={chips} onClearAll={clearEverything} />
            {!isMobile && <DesktopSortDropdown sort={sort} sorts={sorts} onSelect={chooseSort} />}
          </div>

          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
            <aside className="eneba-desktop-only eneba-panel" style={{ width: 250, flexShrink: 0, padding: 18 }}>
              <FilterBody filters={filters} apply={apply} />
            </aside>

            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
              <CatalogResultsSection
                state={state}
                hasActiveFilters={filterCount > 0}
                callbacks={{ onRetry: retry, onClearFilters: clearAll, onClearAll: clearEverything, onLoadMore: loadMore }}
              />
            </div>
          </div>
        </div>
      </main>

      {isMobile && mobileFilterOpen && (
        <MobileFilterDrawer
          triggerRef={mobileFilterBtnRef}
          onClose={() => setMobileFilterOpen(false)}
          onClearAll={clearEverything}
          hasActiveFilters={filterCount > 0}
          sorting={{ sort, sorts, onSelect: chooseSort }}
          filtering={{ filters, apply }}
        />
      )}

      <StoreFooterFull />
    </div>
  );
}
