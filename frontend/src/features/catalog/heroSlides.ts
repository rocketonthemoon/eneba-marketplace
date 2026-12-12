// The home page hero: the most-bought products (`sort=popular`, ranked by sold_count).

import type { ProductSummary } from '@/shared/types';

export const HERO_SIZE = 4;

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
