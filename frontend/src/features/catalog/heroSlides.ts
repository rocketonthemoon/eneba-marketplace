// The home page hero: the most-bought products (`sort=popular`, ranked by sold_count).

import type { ProductSummary } from '@/shared/types';

export const HERO_SIZE = 10;

/** How many narrow strips sit beside the large slide on desktop. */
export const DESKTOP_STRIPS = 3;

export interface HeroSlide {
  id: string;
  title: string;
  image: string;
  priceCents: number;
  path: string;
}

type HeroSource = Pick<ProductSummary, 'id' | 'slug' | 'title' | 'coverUrl' | 'priceCents'>;

/** One slide per product, best-seller first, at most HERO_SIZE. */
export function heroSlides(products: readonly HeroSource[]): HeroSlide[] {
  return products.slice(0, HERO_SIZE).map((p) => ({
    id: p.id,
    title: p.title,
    image: p.coverUrl,
    priceCents: p.priceCents,
    path: `/product/${p.slug}`,
  }));
}

/** How far (px) a drag must go before it counts as a swipe rather than a tap. */
export const SWIPE_MIN_PX = 40;

/**
 * The slide step for a drag: left is the next slide (+1), right the previous
 * (-1). A short drag is a tap, and a mostly vertical one is the page scrolling (0).
 */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** An index moved past either end comes round to the other. */
export function wrapIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

/** The slide a snapping strip shows, from its scroll offset and slide width. */
export function slideAt(scrollLeft: number, slideWidth: number, count: number): number {
  if (slideWidth <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / slideWidth)));
}

/** The slides shown as narrow strips on desktop: the next few after the active one, wrapping, never the same twice. */
export function nextSlides(active: number, count: number): number[] {
  const shown = Math.min(DESKTOP_STRIPS, Math.max(0, count - 1));
  return Array.from({ length: shown }, (_, i) => wrapIndex(active + 1 + i, count));
}
