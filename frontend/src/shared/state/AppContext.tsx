import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { PRODUCTS } from '../mocks/catalog';
import type { CartItem, Order, Product, UserState, WalletTx } from '../types';

interface AppContextValue {
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  user: UserState;
  profileCompletionPct: number;
  cart: CartItem[];
  promoCode: string;
  promoDiscountPct: number;
  wishlistIds: string[];
  orders: Order[];
  latestOrder: Order | null;
  topupBalance: number;
  bonusBalance: number;
  cashbackBalance: number;
  pendingCashback: number;
  enebiumBalance: number;
  enebiumJoined: boolean;
  transactions: WalletTx[];
  toastMessage: string | null;
  slowNetwork: boolean;
  isCatalogLoading: boolean;
  isHeaderLoading: boolean;
  simulateNetworkError: boolean;
  categoriesDrawerOpen: boolean;
  cartPopoverOpen: boolean;
  avatarMenuOpen: boolean;
  localeModalOpen: boolean;
  setCategoriesDrawerOpen: (v: boolean) => void;
  setCartPopoverOpen: (v: boolean) => void;
  setAvatarMenuOpen: (v: boolean) => void;
  setLocaleModalOpen: (v: boolean) => void;
  setSlowNetwork: (v: boolean) => void;
  setCatalogLoading: (v: boolean) => void;
  setHeaderLoading: (v: boolean) => void;
  triggerBriefReload: () => void;
  setSimulateNetworkError: (v: boolean) => void;
  showToast: (msg: string) => void;
  signInWithGoogle: () => void;
  signInWithMagicLink: (email: string) => void;
  signOut: () => void;
  toggleWishlist: (productId: string) => void;
  clearWishlist: () => void;
  addToCart: (product: Product, offerId?: string) => void;
  updateCartQty: (productId: string, offerId: string, delta: number) => void;
  removeFromCart: (productId: string, offerId: string) => void;
  applyPromoCode: (code: string) => boolean;
  placeOrderStripeTest: (opts: {
    useWallet: boolean;
    useCashback: boolean;
    paymentMethodLabel: string;
  }) => Order | null;
  topUpWallet: (amount: number, method: string) => void;
  transferBonusToWallet: () => void;
  claimAllPendingCashback: () => void;
  redeemGiftCard: (code: string) => { ok: boolean; message: string };
  updateUserProfile: (patch: Partial<UserState>) => void;
  toggleLinkedProvider: (provider: string) => void;
  toggleTwoFactor: () => void;
  toggleNotification: (key: keyof UserState['notifications']) => void;
  joinEnebiumClub: () => void;
  spinEnebiumReward: () => number;
}

const STORAGE_KEY = 'eneba_marketplace_state_v1';

interface PersistedState {
  user: UserState;
  cart: CartItem[];
  promoCode: string;
  wishlistIds: string[];
  orders: Order[];
  topupBalance: number;
  bonusBalance: number;
  cashbackBalance: number;
  enebiumBalance: number;
  enebiumJoined: boolean;
  transactions: WalletTx[];
}

const INITIAL_STATE: PersistedState = {
  user: {
    signedIn: false,
    username: '',
    email: '',
    avatarInitials: '',
    fullName: '',
    country: 'Lithuania',
    currency: 'EUR',
    language: 'English',
    vatCode: '',
    companyCode: '',
    twoFactorEnabled: false,
    linkedProviders: {
      Google: false,
      Steam: false,
      Facebook: false,
      'X-twitter': false,
      Twitch: false,
      Discord: false,
      Apple: false,
    },
    notifications: {
      wishlistDrops: true,
      cashbackExpiry: true,
      dealsNewsletter: false,
    },
  },
  cart: [],
  promoCode: '',
  wishlistIds: [],
  orders: [],
  topupBalance: 0,
  bonusBalance: 0,
  cashbackBalance: 0,
  enebiumBalance: 0,
  enebiumJoined: false,
  transactions: [],
};

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw);
    const savedLang = parsed?.user?.language === 'Lithuanian' ? 'Lithuanian' : 'English';
    return {
      ...INITIAL_STATE,
      ...parsed,
      user: {
        ...INITIAL_STATE.user,
        ...(parsed?.user ?? {}),
        country: 'Lithuania',
        currency: 'EUR',
        language: savedLang,
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [slowNetwork, setSlowNetwork] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [headerLoading, setHeaderLoading] = useState(false);
  const [simulateNetworkError, setSimulateNetworkError] = useState(false);

  const triggerBriefReload = () => {
    setCatalogLoading(true);
    setHeaderLoading(true);
    window.setTimeout(() => {
      setCatalogLoading(false);
      setHeaderLoading(false);
    }, 550);
  };
  const [categoriesDrawerOpen, setCategoriesDrawerOpen] = useState(false);
  const [cartPopoverOpen, setCartPopoverOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [localeModalOpen, setLocaleModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in private mode
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const pendingCashback = useMemo(
    () =>
      state.orders.reduce(
        (sum, ord) =>
          sum + ord.items.reduce((s, it) => (it.cashbackClaimed ? s : s + it.cashbackAmt), 0),
        0
      ),
    [state.orders]
  );

  const profileCompletionPct = useMemo(() => {
    if (!state.user.signedIn) return 0;
    let tasks = 1;
    if (state.user.email.trim()) tasks += 1;
    if (state.user.fullName.trim()) tasks += 1;
    if (state.user.twoFactorEnabled) tasks += 1;
    if (state.user.linkedProviders.Steam) tasks += 1;
    if (state.user.vatCode.trim() || state.user.companyCode.trim()) tasks += 1;
    return Math.min(100, Math.round((tasks / 6) * 100));
  }, [state.user]);

  const promoDiscountPct = 0;

  const signInWithGoogle = () => {
    showToast('Connect Google OAuth in backend (/api/auth/google) to sign in');
  };

  const signInWithMagicLink = (email: string) => {
    if (!email.trim()) {
      showToast('Enter a valid email address');
      return;
    }
    showToast('Connect email auth in backend (/api/auth/magic-link) to send verification');
  };

  const signOut = () => {
    setAvatarMenuOpen(false);
    setState((s) => ({ ...s, user: { ...INITIAL_STATE.user } }));
    showToast('Signed out');
  };

  const toggleWishlist = (productId: string) => {
    setState((s) => {
      const exists = s.wishlistIds.includes(productId);
      const next = exists
        ? s.wishlistIds.filter((id) => id !== productId)
        : [productId, ...s.wishlistIds];
      const title = products.find((p) => p.id === productId)?.title ?? 'Product';
      showToast(exists ? `Removed "${title}" from Wishlist` : `Saved "${title}" to Wishlist`);
      return { ...s, wishlistIds: next };
    });
  };

  const clearWishlist = () => {
    setState((s) => ({ ...s, wishlistIds: [] }));
    showToast('Wishlist cleared');
  };

  const addToCart = (product: Product, offerId?: string) => {
    if (product.soldOut) {
      showToast('This item is currently out of stock');
      return;
    }
    const chosenOffer =
      product.offers.find((o) => o.id === offerId) ??
      product.offers[0] ?? {
        id: `${product.id}-default`,
        sellerName: 'Verified Seller',
        price: product.price,
        originalPrice: product.originalPrice,
        cashbackPct: product.cashbackPct,
      };

    const cb = Number(((chosenOffer.price * chosenOffer.cashbackPct) / 100).toFixed(2));
    setState((s) => {
      const idx = s.cart.findIndex(
        (c) => c.productId === product.id && c.offerId === chosenOffer.id
      );
      if (idx >= 0) {
        const nextCart = [...s.cart];
        nextCart[idx] = { ...nextCart[idx], quantity: nextCart[idx].quantity + 1 };
        return { ...s, cart: nextCart };
      }
      return {
        ...s,
        cart: [
          ...s.cart,
          {
            productId: product.id,
            offerId: chosenOffer.id,
            sellerName: chosenOffer.sellerName,
            title: product.title,
            region: product.region,
            platform: product.platform,
            coverUrl: product.coverUrl,
            unitPrice: chosenOffer.price,
            originalPrice: chosenOffer.originalPrice,
            cashbackAmt: cb,
            quantity: 1,
          },
        ],
      };
    });
    showToast(`Added ${product.title} to cart`);
  };

  const updateCartQty = (productId: string, offerId: string, delta: number) => {
    setState((s) => ({
      ...s,
      cart: s.cart
        .map((c) =>
          c.productId === productId && c.offerId === offerId
            ? { ...c, quantity: Math.max(0, c.quantity + delta) }
            : c
        )
        .filter((c) => c.quantity > 0),
    }));
  };

  const removeFromCart = (productId: string, offerId: string) => {
    setState((s) => ({
      ...s,
      cart: s.cart.filter((c) => !(c.productId === productId && c.offerId === offerId)),
    }));
  };

  const applyPromoCode = (code: string) => {
    if (!code.trim()) {
      showToast('Enter a promo code');
      return false;
    }
    showToast('Promo validation requires the backend API (/api/promotions/validate)');
    return false;
  };

  const placeOrderStripeTest = (): Order | null => {
    showToast('Checkout requires the Go backend & Stripe PaymentIntent endpoint (/api/checkout)');
    return null;
  };

  const topUpWallet = (amount: number, method: string) => {
    showToast(`Wallet top-up (€${amount.toFixed(2)} via ${method}) requires backend Stripe/payment webhook`);
  };

  const transferBonusToWallet = () => {
    if (state.bonusBalance <= 0) {
      showToast('No bonus funds available to transfer');
      return;
    }
    const amt = state.bonusBalance;
    setState((s) => ({
      ...s,
      topupBalance: Number((s.topupBalance + amt).toFixed(2)),
      bonusBalance: 0,
    }));
  };

  const claimAllPendingCashback = () => {
    if (pendingCashback <= 0) {
      showToast('No pending cashback available');
      return;
    }
    showToast('Cashback claim requires the backend API (/api/wallet/claim-cashback)');
  };

  const redeemGiftCard = (code: string) => {
    if (!code.trim()) {
      return { ok: false, message: 'Enter a gift card code' };
    }
    return {
      ok: false,
      message: 'Gift card redemption requires the backend API (/api/giftcards/redeem)',
    };
  };

  const updateUserProfile = (patch: Partial<UserState>) => {
    setState((s) => ({
      ...s,
      user: {
        ...s.user,
        ...patch,
        country: 'Lithuania',
        currency: 'EUR',
        language: patch.language === 'Lithuanian' ? 'Lithuanian' : patch.language === 'English' ? 'English' : s.user.language,
      },
    }));
    showToast('Preferences saved');
  };

  const toggleLinkedProvider = (provider: string) => {
    setState((s) => {
      const next = !s.user.linkedProviders[provider];
      return {
        ...s,
        user: {
          ...s.user,
          linkedProviders: { ...s.user.linkedProviders, [provider]: next },
        },
      };
    });
  };

  const toggleTwoFactor = () => {
    setState((s) => ({
      ...s,
      user: { ...s.user, twoFactorEnabled: !s.user.twoFactorEnabled },
    }));
  };

  const toggleNotification = (key: keyof UserState['notifications']) => {
    setState((s) => ({
      ...s,
      user: {
        ...s.user,
        notifications: { ...s.user.notifications, [key]: !s.user.notifications[key] },
      },
    }));
  };

  const joinEnebiumClub = () => {
    showToast('Enebium membership requires backend account integration (/api/enebium/join)');
  };

  const spinEnebiumReward = () => {
    showToast('Rewards require backend Enebium ledger integration');
    return 0;
  };

  const value: AppContextValue = {
    products,
    setProducts,
    user: state.user,
    profileCompletionPct,
    cart: state.cart,
    promoCode: state.promoCode,
    promoDiscountPct,
    wishlistIds: state.wishlistIds,
    orders: state.orders,
    latestOrder: state.orders[0] ?? null,
    topupBalance: state.topupBalance,
    bonusBalance: state.bonusBalance,
    cashbackBalance: state.cashbackBalance,
    pendingCashback,
    enebiumBalance: state.enebiumBalance,
    enebiumJoined: state.enebiumJoined,
    transactions: state.transactions,
    toastMessage,
    slowNetwork,
    isCatalogLoading: catalogLoading || slowNetwork,
    isHeaderLoading: headerLoading || slowNetwork,
    simulateNetworkError,
    categoriesDrawerOpen,
    cartPopoverOpen,
    avatarMenuOpen,
    localeModalOpen,
    setCategoriesDrawerOpen,
    setCartPopoverOpen,
    setAvatarMenuOpen,
    setLocaleModalOpen,
    setSlowNetwork,
    setCatalogLoading,
    setHeaderLoading,
    triggerBriefReload,
    setSimulateNetworkError,
    showToast,
    signInWithGoogle,
    signInWithMagicLink,
    signOut,
    toggleWishlist,
    clearWishlist,
    addToCart,
    updateCartQty,
    removeFromCart,
    applyPromoCode,
    placeOrderStripeTest,
    topUpWallet,
    transferBonusToWallet,
    claimAllPendingCashback,
    redeemGiftCard,
    updateUserProfile,
    toggleLinkedProvider,
    toggleTwoFactor,
    toggleNotification,
    joinEnebiumClub,
    spinEnebiumReward,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
