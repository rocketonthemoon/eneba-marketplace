import { useRef, useSyncExternalStore } from 'react';
import type React from 'react';
import { useLocation } from 'react-router-dom';
import { Link, useNavigate } from '@/shared/i18n/router';
import { loginHref } from '@/shared/i18n/routing';
import { useCart, type CartLine } from '../cart/cart';
import { formatCents } from '../money/money';
import { useI18n } from '../i18n/i18n';
import type { MessageKey } from '../i18n/en';
import type { Lang, Params } from '../i18n/translate';
import { displayName, initials, useSession, type User as SessionUser } from '../session/session';
import { useApp } from '../state/AppContext';
import { useDialogFocus } from '../ui/useDialogFocus';
import { CategorySidePanel } from './CategorySidePanel';
import { useHeaderSlots } from './headerSlots';
import {
  CartIcon,
  CashbackPlusIcon,
  EnebaLogo,
  GamepadIcon,
  GemIcon,
  HeartIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  SettingsCogIcon,
  UserIcon,
  WalletIcon,
} from '../ui/EnebaIcons';

type TranslateFn = (key: MessageKey, params?: Params) => string;

interface CartPopoverProps {
  cart: readonly CartLine[];
  cartCount: number;
  subtotalCents: number;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onRemove: (productId: string) => void;
  onNavigate: (path: string) => void;
  t: TranslateFn;
}

function DesktopCartPopover({ cart, cartCount, subtotalCents, triggerRef, onClose, onRemove, onNavigate, t }: CartPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: true, containerRef: popoverRef, triggerRef, isModal: false, onClose });

  return (
    <div
      ref={popoverRef}
      tabIndex={-1}
      role="dialog"
      aria-label={t('header.cart')}
      style={{
        position: 'absolute',
        top: 42,
        right: 0,
        width: 340,
        backgroundColor: 'var(--color-bg-card)',
        border: '1px solid var(--color-border-subtle)',
        boxShadow: 'var(--shadow-dropdown)',
        padding: 'var(--space-10)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-6)',
        zIndex: 80,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 'var(--fs-14)', fontWeight: 800 }}>{t('header.cartTitle', { count: cartCount })}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          style={{ background: 'transparent', border: 'none', color: 'var(--color-text)', fontWeight: 800, minWidth: 28, minHeight: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          ✕
        </button>
      </div>
      {cart.length === 0 ? (
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center', padding: '12px 0' }}>
          {t('header.cartEmpty')}
        </span>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
            {cart.map((item) => (
              <div
                key={item.productId}
                style={{ display: 'flex', alignItems: 'center', gap: 10, backgroundColor: 'var(--color-bg-section-alt)', padding: 8 }}
              >
                <img src={item.coverUrl} alt={item.title} style={{ width: 38, height: 50, objectFit: 'cover' }} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.title}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                    {t('header.qty', { region: item.region, quantity: item.quantity })}
                  </span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 800 }}>{formatCents(item.unitPriceCents * item.quantity)}</span>
                <button
                  type="button"
                  onClick={() => onRemove(item.productId)}
                  aria-label={t('header.removeItem', { title: item.title })}
                  style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 12, minWidth: 28, minHeight: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--color-border-subtle)' }}>
            <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{t('header.subtotal')}</span>
            <span style={{ fontSize: 18, fontWeight: 800 }}>{formatCents(subtotalCents)}</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="eneba-btn-outline"
              style={{ flex: 1, height: 38, fontSize: 13 }}
              onClick={() => {
                onClose();
                onNavigate('/cart');
              }}
            >
              {t('header.viewCart')}
            </button>
            <button
              type="button"
              className="eneba-btn-primary"
              style={{ flex: 1, height: 38, fontSize: 13 }}
              onClick={() => {
                onClose();
                onNavigate('/checkout');
              }}
            >
              {t('header.checkout')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

interface AvatarMenuRow {
  id: string;
  label: string;
  path: string;
  icon: React.ReactNode;
  badge?: string;
}

const MOBILE_MEDIA_QUERY = '(max-width: 860px)';

function subscribeMediaQuery(callback: () => void): () => void {
  const media = window.matchMedia(MOBILE_MEDIA_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function getIsMobileSnapshot(): boolean {
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function useIsMobile(): boolean {
  return useSyncExternalStore(subscribeMediaQuery, getIsMobileSnapshot, () => false);
}

function buildAvatarMenuRows(totalWallet: number, t: TranslateFn): AvatarMenuRow[] {
  return [
    { id: 'wishlist', label: t('header.menu.wishlist'), path: '/wishlist', icon: <HeartIcon size={18} /> },
    { id: 'account', label: t('header.menu.account'), path: '/account', icon: <UserIcon size={18} /> },
    { id: 'settings', label: t('header.menu.settings'), path: '/settings', icon: <SettingsCogIcon size={18} /> },
    { id: 'balance', label: t('header.menu.balance'), path: '/wallet', icon: <WalletIcon size={18} />, badge: `€${totalWallet.toFixed(2)}` },
    { id: 'enebium', label: t('header.menu.enebium'), path: '/enebium', icon: <GemIcon size={18} /> },
    { id: 'cashback', label: t('header.menu.cashback'), path: '/wallet?tab=cashback', icon: <CashbackPlusIcon size={18} /> },
    { id: 'orders', label: t('header.menu.orders'), path: '/orders', icon: <CartIcon size={18} /> },
    { id: 'keys', label: t('header.menu.keys'), path: '/keys', icon: <GamepadIcon size={18} /> },
  ];
}

interface DesktopAvatarPopoverProps {
  me: SessionUser;
  totalWallet: number;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectPath: (path: string) => void;
  onSignOut: () => void;
  t: TranslateFn;
}

function DesktopAvatarPopover({ me, totalWallet, triggerRef, onClose, onSelectPath, onSignOut, t }: DesktopAvatarPopoverProps) {
  const rows = buildAvatarMenuRows(totalWallet, t);
  const popoverRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: true, containerRef: popoverRef, triggerRef, isModal: false, onClose });

  return (
    <div
      ref={popoverRef}
      tabIndex={-1}
      role="dialog"
      aria-label={t('header.accountMenu')}
      style={{
        position: 'absolute',
        top: 48,
        right: 0,
        width: 290,
        backgroundColor: 'var(--color-portal-popover)',
        boxShadow: 'var(--shadow-dropdown)',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        zIndex: 85,
      }}
    >
      <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>
          {initials(me)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 800 }}>{displayName(me)}</span>
          <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{me.email}</span>
        </div>
      </div>

      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onSelectPath(row.path)}
          style={{
            height: 41,
            padding: '0 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: row.id === 'wishlist' ? '1px solid var(--color-border-subtle)' : 'none',
            color: '#fff',
            fontSize: 14,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {row.icon}
            <span>{row.label}</span>
          </div>
          {row.badge && <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-cashback)' }}>{row.badge}</span>}
        </button>
      ))}

      <button
        type="button"
        onClick={onSignOut}
        style={{
          height: 41,
          padding: '0 20px',
          background: 'transparent',
          border: 'none',
          color: '#fff',
          fontSize: 14,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <LogoutIcon size={18} />
        <span>{t('header.logout')}</span>
      </button>
    </div>
  );
}

interface DesktopAccountControlProps {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  me: SessionUser | null;
  loginTo: string;
  avatarMenuOpen: boolean;
  totalWallet: number;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onSelectPath: (path: string) => void;
  onSignOut: () => void;
  t: TranslateFn;
}

function DesktopAccountControl({
  authStatus,
  me,
  loginTo,
  avatarMenuOpen,
  totalWallet,
  onToggleMenu,
  onCloseMenu,
  onSelectPath,
  onSignOut,
  t,
}: DesktopAccountControlProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  if (authStatus === 'loading') {
    return <div aria-hidden="true" style={{ width: 38, height: 38 }} />;
  }
  if (!me) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-13)', fontWeight: 800 }}>
        <UserIcon size={18} />
        <Link to={loginTo} style={{ color: 'var(--color-text)', textDecoration: 'none' }}>{t('header.login')}</Link>
      </div>
    );
  }
  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t('header.accountMenu')}
        aria-haspopup="dialog"
        aria-expanded={avatarMenuOpen}
        onClick={onToggleMenu}
        style={{
          width: 38,
          height: 38,
          borderRadius: 999,
          backgroundColor: 'var(--color-bg-tile)',
          border: '2px solid var(--color-cashback)',
          color: '#fff',
          fontSize: 13,
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {initials(me)}
      </button>
      {avatarMenuOpen && (
        <DesktopAvatarPopover
          me={me}
          totalWallet={totalWallet}
          triggerRef={triggerRef}
          onClose={onCloseMenu}
          onSelectPath={onSelectPath}
          onSignOut={onSignOut}
          t={t}
        />
      )}
    </div>
  );
}

function DesktopLocaleButton({ lang, onOpen, t }: { lang: Lang; onOpen: () => void; t: TranslateFn }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('header.locale')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-4)',
        color: 'var(--color-text)',
        background: 'transparent',
        border: 'none',
        fontSize: 'var(--fs-13)',
        fontWeight: 600,
        padding: '6px 4px',
      }}
    >
      <img src="/assets/0d979506.svg" alt="" aria-hidden="true" style={{ width: 18, height: 14, borderRadius: 999, objectFit: 'cover' }} />
      <span>{t('header.localeShort', { language: t(lang === 'lt' ? 'language.lt' : 'language.en') })}</span>
    </button>
  );
}

function DesktopNavBar({ categoriesOpen, onToggleCategories, t }: { categoriesOpen: boolean; onToggleCategories: () => void; t: TranslateFn }) {
  return (
    <nav className="eneba-nav-bar">
      <div className="eneba-nav-inner">
        <button
          type="button"
          aria-expanded={categoriesOpen}
          onClick={onToggleCategories}
          className={`eneba-nav-link ${categoriesOpen ? 'eneba-nav-link--active' : ''}`}
          style={{ background: categoriesOpen ? 'var(--color-bg-card)' : 'transparent', border: 'none' }}
        >
          <MenuIcon size={18} />
          <span>{t('header.categories')}</span>
        </button>
        <Link to="/store" className="eneba-nav-link">{t('header.nav.all')}</Link>
        <Link to="/store?type=game" className="eneba-nav-link">{t('header.nav.games')}</Link>
        <Link to="/store?type=giftcard" className="eneba-nav-link">{t('header.nav.giftCards')}</Link>
        <Link to="/enebium" className="eneba-nav-link">{t('header.nav.enebium')}</Link>
        <Link to="/wallet" className="eneba-nav-link">{t('header.nav.wallet')}</Link>
      </div>
    </nav>
  );
}

interface MobileHeaderBarProps {
  me: SessionUser | null;
  cartCount: number;
  avatarMenuOpen: boolean;
  accountTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onOpenCategories: () => void;
  onAccountClick: () => void;
  t: TranslateFn;
}

function MobileHeaderBar({ me, cartCount, avatarMenuOpen, accountTriggerRef, onOpenCategories, onAccountClick, t }: MobileHeaderBarProps) {
  return (
    <header
      className="eneba-mobile-only eneba-mobile-header"
      style={{
        width: '100%',
        height: 60,
        backgroundColor: 'var(--color-bg-primary)',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--color-border-subtle)',
        position: 'relative',
        zIndex: 40,
      }}
    >
      <div className="eneba-mobile-header-group">
        <button
          type="button"
          className="eneba-mobile-header-btn"
          aria-label={t('header.categoriesMenu')}
          onClick={onOpenCategories}
          style={{ background: 'transparent', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <MenuIcon size={22} />
        </button>
        <Link to="/" aria-label={t('header.home')} className="eneba-mobile-logo" style={{ display: 'flex', alignItems: 'center' }}>
          <EnebaLogo width={102} height={32} />
        </Link>
      </div>
      <div className="eneba-mobile-header-group">
        <Link to="/store" aria-label={t('header.search')} className="eneba-mobile-header-btn" style={{ color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <SearchIcon size={20} />
        </Link>
        <Link to="/wishlist" aria-label={t('header.wishlist')} className="eneba-mobile-header-btn" style={{ color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <HeartIcon size={20} />
        </Link>
        <Link to="/cart" aria-label={t('header.cart')} className="eneba-mobile-header-btn" style={{ color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <CartIcon size={20} />
          {cartCount > 0 && (
            <span style={{ position: 'absolute', top: 6, right: 2, minWidth: 16, height: 16, borderRadius: 999, backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {cartCount}
            </span>
          )}
        </Link>
        <button
          ref={accountTriggerRef}
          type="button"
          className="eneba-mobile-header-btn"
          aria-label={t('header.accountMenu')}
          aria-haspopup={me ? 'dialog' : undefined}
          aria-expanded={me ? avatarMenuOpen : undefined}
          onClick={onAccountClick}
          style={{ background: 'transparent', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {me ? (
            <div style={{ width: 30, height: 30, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>
              {initials(me)}
            </div>
          ) : (
            <UserIcon size={20} />
          )}
        </button>
      </div>
    </header>
  );
}

interface MobileAvatarDrawerProps {
  me: SessionUser;
  totalWallet: number;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectPath: (path: string) => void;
  onSignOut: () => void;
  t: TranslateFn;
}

function MobileAvatarDrawer({ me, totalWallet, triggerRef, onClose, onSelectPath, onSignOut, t }: MobileAvatarDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: true, containerRef: drawerRef, triggerRef, isModal: true, onClose });
  const rows = buildAvatarMenuRows(totalWallet, t);

  return (
    <div
      ref={drawerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('header.accountMenu')}
      className="eneba-mobile-only"
      style={{ position: 'fixed', inset: 0, backgroundColor: '#290e67', zIndex: 110, flexDirection: 'column', overflowY: 'auto', color: '#fff' }}
    >
      <div style={{ height: 60, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border-subtle)' }}>
        <EnebaLogo width={100} height={31} />
        <button type="button" aria-label={t('common.close')} onClick={onClose} style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', fontSize: 18, fontWeight: 800 }}>
          ✕
        </button>
      </div>
      <div style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div style={{ width: 42, height: 42, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
          {initials(me)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 14, fontWeight: 800 }}>{displayName(me)}</span>
          <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{me.email}</span>
        </div>
      </div>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onSelectPath(row.path)}
          style={{
            height: 54,
            padding: '0 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {row.icon}
            <span>{row.label}</span>
          </span>
          {row.badge && <span style={{ color: 'var(--color-cashback)', fontWeight: 800 }}>{row.badge}</span>}
        </button>
      ))}
      <button
        type="button"
        onClick={onSignOut}
        style={{ height: 54, padding: '0 20px', background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 15, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 12 }}
      >
        <LogoutIcon size={18} />
        <span>{t('header.logout')}</span>
      </button>
    </div>
  );
}

interface DesktopCartControlProps {
  cart: ReturnType<typeof useCart>['lines'];
  cartCount: number;
  subtotalCents: number;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onRemove: (id: string) => void;
  onNavigate: (path: string) => void;
  t: TranslateFn;
}

function DesktopCartControl({
  cart,
  cartCount,
  subtotalCents,
  open,
  onToggle,
  onClose,
  onRemove,
  onNavigate,
  t,
}: DesktopCartControlProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t('header.cart')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggle}
        className="eneba-icon-btn"
        style={{ position: 'relative', width: 32, height: 32 }}
      >
        <CartIcon size={22} />
        {cartCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -2,
              right: -4,
              minWidth: 16,
              height: 16,
              borderRadius: 999,
              backgroundColor: 'var(--color-yellow)',
              color: '#000',
              fontSize: 10,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
            }}
          >
            {cartCount}
          </span>
        )}
      </button>
      {open && (
        <DesktopCartPopover
          cart={cart}
          cartCount={cartCount}
          subtotalCents={subtotalCents}
          triggerRef={triggerRef}
          onClose={onClose}
          onRemove={onRemove}
          onNavigate={onNavigate}
          t={t}
        />
      )}
    </div>
  );
}

export function StoreHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginTo = loginHref(location.pathname + location.search + location.hash);
  const {
    topupBalance,
    bonusBalance,
    categoriesDrawerOpen,
    cartPopoverOpen,
    avatarMenuOpen,
    setCategoriesDrawerOpen,
    setCartPopoverOpen,
    setAvatarMenuOpen,
    setLocaleModalOpen,
  } = useApp();
  const { lines: cart, count: cartCount, remove: removeFromCart } = useCart();
  const { Search } = useHeaderSlots();
  const { state: auth, signOut } = useSession();
  const { lang, t } = useI18n();
  const isMobile = useIsMobile();
  const mobileAccountRef = useRef<HTMLButtonElement>(null);
  const me = auth.status === 'signedIn' ? auth.user : null;

  const handleSignOut = () => {
    setAvatarMenuOpen(false);
    void signOut();
  };
  const selectMenuPath = (path: string) => {
    setAvatarMenuOpen(false);
    navigate(path);
  };

  const totalWallet = topupBalance + bonusBalance;
  const cartSubtotalCents = cart.reduce((sum, i) => sum + i.unitPriceCents * i.quantity, 0);

  return (
    <>
      <a href="#main-content" className="eneba-skip-link">{t('common.skipToContent')}</a>
      <header className="eneba-header eneba-desktop-only" style={{ position: 'relative', zIndex: 40 }}>
        <div className="eneba-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 28, flex: 1 }}>
            <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
              <EnebaLogo width={155} height={48} />
            </Link>
            {Search ? <Search /> : <div style={{ flex: 1, maxWidth: 550 }} />}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-10)', position: 'relative', minWidth: 160, justifyContent: 'flex-end' }}>
            <DesktopLocaleButton lang={lang} onOpen={() => setLocaleModalOpen(true)} t={t} />
            <Link to="/wishlist" aria-label={t('header.wishlist')} className="eneba-icon-btn" style={{ position: 'relative', width: 32, height: 32 }}>
              <HeartIcon size={22} />
            </Link>
            <DesktopCartControl
              cart={cart}
              cartCount={cartCount}
              subtotalCents={cartSubtotalCents}
              open={!isMobile && cartPopoverOpen}
              onToggle={() => {
                setCartPopoverOpen(!cartPopoverOpen);
                setAvatarMenuOpen(false);
              }}
              onClose={() => setCartPopoverOpen(false)}
              onRemove={removeFromCart}
              onNavigate={navigate}
              t={t}
            />
            <DesktopAccountControl
              authStatus={auth.status}
              me={me}
              loginTo={loginTo}
              avatarMenuOpen={!isMobile && avatarMenuOpen}
              totalWallet={totalWallet}
              onToggleMenu={() => {
                setAvatarMenuOpen(!avatarMenuOpen);
                setCartPopoverOpen(false);
              }}
              onCloseMenu={() => setAvatarMenuOpen(false)}
              onSelectPath={selectMenuPath}
              onSignOut={handleSignOut}
              t={t}
            />
          </div>
        </div>

        <DesktopNavBar
          categoriesOpen={categoriesDrawerOpen}
          onToggleCategories={() => setCategoriesDrawerOpen(!categoriesDrawerOpen)}
          t={t}
        />
      </header>

      <MobileHeaderBar
        me={me}
        cartCount={cartCount}
        avatarMenuOpen={avatarMenuOpen}
        accountTriggerRef={mobileAccountRef}
        onOpenCategories={() => setCategoriesDrawerOpen(true)}
        onAccountClick={() => (me ? setAvatarMenuOpen(true) : navigate(loginTo))}
        t={t}
      />

      <CategorySidePanel open={categoriesDrawerOpen} onClose={() => setCategoriesDrawerOpen(false)} />

      {isMobile && avatarMenuOpen && me && (
        <MobileAvatarDrawer
          me={me}
          totalWallet={totalWallet}
          triggerRef={mobileAccountRef}
          onClose={() => setAvatarMenuOpen(false)}
          onSelectPath={selectMenuPath}
          onSignOut={handleSignOut}
          t={t}
        />
      )}
    </>
  );
}
