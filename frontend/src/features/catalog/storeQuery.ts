// The store page keeps its whole state in the URL (search.md "Keep search
// state in the URL", US-2.3). These pure functions read it, validate it and
// turn it into the API's query string.

import { centsToEuroInput, eurosToCents } from '@/shared/money/money';
import type { MessageKey } from '@/shared/i18n/en';
import type { ProductType } from '@/shared/types';

export const PRODUCT_TYPES: { id: ProductType; label: MessageKey }[] = [
  { id: 'game', label: 'type.game' },
  { id: 'dlc', label: 'type.dlc' },
  { id: 'giftcard', label: 'type.giftcard' },
  { id: 'egift', label: 'type.egift' },
];
export const PLATFORMS = ['Steam', 'PlayStation', 'Xbox', 'Nintendo', 'Other'] as const;
export const REGIONS = [
  { id: 'LITHUANIA', label: 'region.LITHUANIA' },
  { id: 'GLOBAL', label: 'region.GLOBAL' },
] as const satisfies readonly { id: string; label: MessageKey }[];

/** The API's genre list (search.md, the genre parameter); dictionary keys for the filter. */
export const GENRES = [
  { id: 'action', label: 'genre.action' },
  { id: 'adventure', label: 'genre.adventure' },
  { id: 'indie', label: 'genre.indie' },
  { id: 'rpg', label: 'genre.rpg' },
  { id: 'shooter', label: 'genre.shooter' },
  { id: 'simulation', label: 'genre.simulation' },
  { id: 'strategy', label: 'genre.strategy' },
] as const satisfies readonly { id: string; label: MessageKey }[];
export type Genre = (typeof GENRES)[number]['id'];

/** The label of a genre id from the API, in the current language; an unknown id is shown as it is. */
export function genreLabel(id: string, t: (key: MessageKey) => string): string {
  const genre = GENRES.find((g) => g.id === id);
  return genre ? t(genre.label) : id;
}

export type Sort = 'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'oldest' | 'popular' | 'alpha_asc' | 'alpha_desc';

export const SORTS: { id: Sort; label: MessageKey }[] = [
  { id: 'relevance', label: 'sort.relevance' },
  { id: 'price_asc', label: 'sort.price_asc' },
  { id: 'price_desc', label: 'sort.price_desc' },
  { id: 'newest', label: 'sort.newest' },
  { id: 'oldest', label: 'sort.oldest' },
  { id: 'alpha_asc', label: 'sort.alpha_asc' },
  { id: 'alpha_desc', label: 'sort.alpha_desc' },
  { id: 'popular', label: 'sort.popular' },
];

export const MAX_QUERY = 200;

export interface StoreFilters {
  q: string;
  types: ProductType[];
  platforms: string[];
  regions: string[];
  genres: Genre[];
  minCents: number | null;
  maxCents: number | null;
  inStock: boolean;
  /** null: the API's default (relevance with q, otherwise newest). */
  sort: Sort | null;
}

function listParam<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[]): T[] {
  const seen = new Set<T>();
  for (const raw of params.getAll(key).flatMap((v) => v.split(','))) {
    const v = raw.trim() as T;
    if (allowed.includes(v)) seen.add(v);
  }
  return [...seen];
}

/** Reads the store URL. Unknown values are dropped, never sent (US-2.3). */
export function parseStoreParams(params: URLSearchParams): StoreFilters {
  const q = (params.get('q') ?? '').trim().slice(0, MAX_QUERY);
  const sortRaw = params.get('sort');
  let sort = SORTS.some((s) => s.id === sortRaw) ? (sortRaw as Sort) : null;
  if (sort === 'relevance' && !q) sort = null; // relevance needs a query
  return {
    q,
    types: listParam(params, 'type', PRODUCT_TYPES.map((t) => t.id)),
    platforms: listParam(params, 'platform', PLATFORMS),
    regions: listParam(params, 'region', REGIONS.map((r) => r.id)),
    genres: listParam(params, 'genre', GENRES.map((g) => g.id)),
    minCents: eurosToCents(params.get('min') ?? ''),
    maxCents: eurosToCents(params.get('max') ?? ''),
    inStock: params.get('in_stock') === 'true',
    sort,
  };
}

/** The page's own URL for a set of filters (prices in euros, as typed). */
export function toStoreParams(f: StoreFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.types.length) p.set('type', f.types.join(','));
  if (f.platforms.length) p.set('platform', f.platforms.join(','));
  if (f.regions.length) p.set('region', f.regions.join(','));
  if (f.genres.length) p.set('genre', f.genres.join(','));
  if (f.minCents !== null) p.set('min', centsToEuroInput(f.minCents));
  if (f.maxCents !== null) p.set('max', centsToEuroInput(f.maxCents));
  if (f.inStock) p.set('in_stock', 'true');
  if (f.sort) p.set('sort', f.sort);
  return p;
}

/** The API query for the same filters (search.md: prices in cents). */
export function toApiParams(f: StoreFilters, perPage = 24): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.types.length) p.set('type', f.types.join(','));
  if (f.platforms.length) p.set('platform', f.platforms.join(','));
  if (f.regions.length) p.set('region', f.regions.join(','));
  if (f.genres.length) p.set('genre', f.genres.join(','));
  if (f.minCents !== null) p.set('min_price', String(f.minCents));
  if (f.maxCents !== null) p.set('max_price', String(f.maxCents));
  if (f.inStock) p.set('in_stock', 'true');
  if (f.sort) p.set('sort', f.sort);
  p.set('per_page', String(perPage));
  return p;
}

/** The sort shown as selected: the API's default when none is chosen (search.md). */
export function effectiveSort(f: StoreFilters): Sort {
  return f.sort ?? (f.q ? 'relevance' : 'newest');
}

/** Adds or removes one value of a list filter. */
export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** How many filters are on, for the mobile "Filters (n)" button. */
export function activeFilterCount(f: StoreFilters): number {
  return f.types.length + f.platforms.length + f.regions.length + f.genres.length + (f.minCents !== null ? 1 : 0) + (f.maxCents !== null ? 1 : 0) + (f.inStock ? 1 : 0);
}
