export type ProductType = 'game' | 'dlc' | 'giftcard' | 'egift';
export type SortOption =
  | 'popular'
  | 'price-asc'
  | 'price-desc'
  | 'date-desc'
  | 'date-asc'
  | 'alpha-asc'
  | 'alpha-desc';

export interface Offer {
  id: string;
  sellerName: string;
  rating: number;
  price: number;
  originalPrice?: number;
  cashbackPct: number;
  isFeatured?: boolean;
  note?: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  productType: ProductType;
  platform: string;
  platformIcon: string;
  region: string;
  regionWarn?: boolean;
  coverUrl: string;
  price: number;
  originalPrice?: number;
  discountPct?: number;
  cashbackPct: number;
  cashbackAmt: number;
  watchingCount: number;
  isLarge?: boolean;
  soldOut?: boolean;
  releaseDate: string;
  publisher: string;
  developer: string;
  description: string;
  activationSteps: string[];
  offers: Offer[];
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
  signedIn: boolean;
  username: string;
  email: string;
  avatarInitials: string;
  fullName: string;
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
