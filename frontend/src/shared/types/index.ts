declare const brand: unique symbol;

/**
 * A string id that the compiler keeps apart from other ids: an OrderId can't
 * be passed where a ProductId is wanted. Values come from the API as is.
 */
export type Brand<T, B extends string> = T & { readonly [brand]: B };
export type ProductId = Brand<string, 'ProductId'>;
export type OrderId = Brand<string, 'OrderId'>;
export type OrderItemId = Brand<string, 'OrderItemId'>;

/** Every order state in orders.md §4. */
export type OrderStatus = 'PENDING' | 'COMPLETED' | 'EXPIRED' | 'NEEDS_FULFILLMENT';

export type ProductType = 'game' | 'dlc' | 'giftcard' | 'egift';
/** A product as lists, the wishlist and the cart get it (api-contracts.md). Money is integer cents. */
export interface ProductSummary {
  id: ProductId;
  slug: string;
  title: string;
  productType: ProductType;
  platform: string;
  region: string;
  coverUrl: string;
  priceCents: number;
  originalPriceCents: number | null;
  availableCount: number;
}

/** `GET /api/products/:slug`: a summary plus the product page's own fields. */
export interface ProductDetail extends ProductSummary {
  publisher: string | null;
  developer: string | null;
  releaseDate: string | null; // YYYY-MM-DD
  description: string | null;
  activationSteps: string[];
  /** Genre ids from the API's fixed list, sorted; empty for gift cards. */
  genres: string[];
}

export interface CartItem {
  productId: string;
  offerId: string;
  sellerName: string;
  title: string;
  region: string;
  platform: string;
  coverUrl: string;
  unitPrice: number;
  originalPrice?: number;
  cashbackAmt: number;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  title: string;
  platform: string;
  region: string;
  coverUrl: string;
  unitPrice: number;
  quantity: number;
  digitalKey: string;
  cashbackAmt: number;
  cashbackClaimed: boolean;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  totalPaid: number;
  walletUsed: number;
  cashbackUsed: number;
  paymentMethod: string;
  status: 'Completed';
  items: OrderItem[];
}

export interface WalletTx {
  id: string;
  type: 'topup' | 'purchase' | 'cashback' | 'giftcard';
  title: string;
  meta: string;
  amount: number;
  status: 'Completed' | 'Claimed' | 'Credited';
}

export interface UserState {
  country: string;
  currency: string;
  language: string;
  vatCode: string;
  companyCode: string;
  twoFactorEnabled: boolean;
  linkedProviders: Record<string, boolean>;
  notifications: {
    wishlistDrops: boolean;
    cashbackExpiry: boolean;
    dealsNewsletter: boolean;
  };
}
