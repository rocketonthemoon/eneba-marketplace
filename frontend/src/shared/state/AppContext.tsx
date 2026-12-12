import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserState, WalletTx } from '../types';

interface AppContextValue {
  user: UserState;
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
  topUpWallet: (amount: number, method: string) => void;
  transferBonusToWallet: () => void;
  claimAllPendingCashback: () => void;
  redeemGiftCard: (code: string) => { ok: boolean; message: string };
  updateUserProfile: (patch: Partial<UserState>) => void;
  joinEnebiumClub: () => void;
  spinEnebiumReward: () => number;
}

const STORAGE_KEY = 'eneba_marketplace_state_v1';

interface PersistedState {
  user: UserState;
  topupBalance: number;
  bonusBalance: number;
  cashbackBalance: number;
  enebiumBalance: number;
  enebiumJoined: boolean;
  transactions: WalletTx[];
}

const INITIAL_STATE: PersistedState = {
  user: {
    country: 'Lithuania',
    currency: 'EUR',
    language: 'English',
  },
  topupBalance: 0,
  bonusBalance: 0,
  cashbackBalance: 0,
  enebiumBalance: 0,
  enebiumJoined: false,
  transactions: [],
};

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Reads back only what this context still keeps. Older copies also held the
 * signed-in user, the cart, prototype orders and profile toggles: those now
 * come from the API (or are out of the MVP), so they are dropped on load.
 */
function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return INITIAL_STATE;
    const saved = parsed as Partial<Record<keyof PersistedState, unknown>>;
    const savedUser = saved.user as { language?: unknown } | undefined;
    return {
      user: { ...INITIAL_STATE.user, language: savedUser?.language === 'Lithuanian' ? 'Lithuanian' : 'English' },
      topupBalance: numberOr(saved.topupBalance, 0),
      bonusBalance: numberOr(saved.bonusBalance, 0),
      cashbackBalance: numberOr(saved.cashbackBalance, 0),
      enebiumBalance: numberOr(saved.enebiumBalance, 0),
      enebiumJoined: saved.enebiumJoined === true,
      transactions: Array.isArray(saved.transactions) ? (saved.transactions as WalletTx[]) : [],
    };
  } catch {
    return INITIAL_STATE;
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // The wallet is out of the MVP: there is no cashback to claim.
  const pendingCashback = 0;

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

  const joinEnebiumClub = () => {
    showToast('Enebium membership requires backend account integration (/api/enebium/join)');
  };

  const spinEnebiumReward = () => {
    showToast('Rewards require backend Enebium ledger integration');
    return 0;
  };

  const value: AppContextValue = {
    user: state.user,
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
    topUpWallet,
    transferBonusToWallet,
    claimAllPendingCashback,
    redeemGiftCard,
    updateUserProfile,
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
