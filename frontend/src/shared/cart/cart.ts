// The cart, as the shared header and product cards see it.
//
// The header badge and the "Add to cart" button on ProductCard live in
// shared/, but shared/ never imports a feature (project-structure.md §3.3).
// So shared/ declares this small interface and features/cart provides it,
// the same shape as shared/session and features/auth.

import { createContext, useContext } from 'react';
import type { ProductSummary } from '../types';

/** One cart line: one product, merged by product id (edge case 4.4). */
export interface CartLine {
  productId: string;
  slug: string;
  title: string;
  platform: string;
  region: string;
  coverUrl: string;
  /** The price the buyer was last shown; checkout sends it to be compared, never charged. */
  unitPriceCents: number;
  quantity: number;
}

export interface Cart {
  lines: readonly CartLine[];
  /** Keys in the cart: the sum of quantities, for the header badge. */
  count: number;
  /** Adds one of the product, capped by stock and cart limits (US-4.1); returns true when the product is in the cart. */
  add: (product: ProductSummary) => boolean;
  remove: (productId: string) => void;
}

export const CartContext = createContext<Cart | null>(null);

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart must be used inside the cart provider');
  return cart;
}
