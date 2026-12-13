import { useEffect, useRef } from 'react';
import type React from 'react';
import { useLocation } from 'react-router-dom';
import { Link, useNavigate } from '@/shared/i18n/router';
import { loginHref } from '@/shared/i18n/routing';
import { useCart } from '../cart/cart';
import { formatCents } from '../money/money';
import { useI18n } from '../i18n/i18n';
import { initials, useSession, type User as SessionUser } from '../session/session';
import { useApp } from '../state/AppContext';
import { useDialogFocus } from '../ui/useDialogFocus';
import { useIsMobile } from '../ui/useIsMobile';
import { DesktopAvatarPopover, MobileAvatarDrawer, type TranslateFn } from './AccountMenu';
import { CategorySidePanel } from './CategorySidePanel';
import { useHeaderSlots } from './headerSlots';
import {
  CartIcon,
  EnebaLogo,
  HeartIcon,
  MenuIcon,
  SearchIcon,
  UserIcon,
} from '../ui/EnebaIcons';

interface CartPopoverProps {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

function DesktopCartPopover({ triggerRef, onClose }: CartPopoverProps) {
  const { lines: cart, count: cartCount, remove: onRemove } = useCart();
  const navigate = useNavigate();
  const { t } = useI18n();
  const popoverRef = useRef<HTMLDivElement>(null);
  const subtotalCents = cart.reduce((sum, i) => sum + i.unitPriceCents * i.quantity, 0);
  useDialogFocus({ open: true, containerRef: popoverRef, triggerRef, isModal: false, onClose });

  const goToCartPage = (target: '/cart' | '/checkout') => {
    onClose();
    navigate(target);
  };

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
              onClick={() => goToCartPage('/cart')}
            >
              {t('header.viewCart')}
            </button>
            <button
              type="button"
              className="eneba-btn-primary"
              style={{ flex: 1, height: 38, fontSize: 13 }}
              onClick={() => goToCartPage('/checkout')}
            >
              {t('header.checkout')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function DesktopAccountControl() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const loginTo = loginHref(location.pathname + location.search + location.hash);
  const { topupBalance, bonusBalance, avatarMenuOpen, setAvatarMenuOpen, setCartPopoverOpen } = useApp();
  const { state: auth, signOut } = useSession();
  const { t } = useI18n();
  const me = auth.status === 'signedIn' ? auth.user : null;

  if (auth.status === 'loading') {
    return <div aria-hidden="true" style={{ width: 38, height: 38 }} />;
  }
  if (!me) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-13)', fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}>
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
        onClick={() => {
          setAvatarMenuOpen(!avatarMenuOpen);
          setCartPopoverOpen(false);
        }}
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
          totalWallet={topupBalance + bonusBalance}
          triggerRef={triggerRef}
          onClose={() => setAvatarMenuOpen(false)}
          onSelectPath={(path) => {
            setAvatarMenuOpen(false);
            navigate(path);
          }}
          onSignOut={() => {
            setAvatarMenuOpen(false);
            void signOut();
          }}
          t={t}
        />
      )}
    </div>
  );
}

function DesktopLocaleButton() {
  const { setLocaleModalOpen } = useApp();
  const { lang, t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => setLocaleModalOpen(true)}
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
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <img src="/assets/0d979506.svg" alt="" aria-hidden="true" style={{ width: 18, height: 14, borderRadius: 999, objectFit: 'cover' }} />
      <span>{t('header.localeShort', { language: t(lang === 'lt' ? 'language.lt' : 'language.en') })}</span>
    </button>
  );
}

function DesktopNavBar({
  categoriesOpen,
  categoriesRef,
  onToggleCategories,
  t,
}: {
  categoriesOpen: boolean;
  categoriesRef: React.RefObject<HTMLButtonElement | null>;
  onToggleCategories: () => void;
  t: TranslateFn;
}) {
  return (
    <nav className="eneba-nav-bar">
      <div className="eneba-nav-inner">
        <button
          ref={categoriesRef}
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
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  me: SessionUser | null;
  cartCount: number;
  avatarMenuOpen: boolean;
  categoriesRef: React.RefObject<HTMLButtonElement | null>;
  accountTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onOpenCategories: () => void;
  onAccountClick: () => void;
  t: TranslateFn;
}

function MobileHeaderBar({
  authStatus,
  me,
  cartCount,
  avatarMenuOpen,
  categoriesRef,
  accountTriggerRef,
  onOpenCategories,
  onAccountClick,
  t,
}: MobileHeaderBarProps) {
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
          ref={categoriesRef}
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
            <span style={{ position: 'absolute', top: 6, right: 2, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 999, backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {cartCount}
            </span>
          )}
        </Link>
        {authStatus === 'loading' ? (
          <div aria-hidden="true" className="eneba-mobile-header-btn" />
        ) : (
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
        )}
      </div>
    </header>
  );
}

function DesktopCartControl() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { count: cartCount } = useCart();
  const { cartPopoverOpen, setCartPopoverOpen, setAvatarMenuOpen } = useApp();
  const { t } = useI18n();
  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t('header.cart')}
        aria-haspopup="dialog"
        aria-expanded={cartPopoverOpen}
        onClick={() => {
          setCartPopoverOpen(!cartPopoverOpen);
          setAvatarMenuOpen(false);
        }}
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
      {cartPopoverOpen && <DesktopCartPopover triggerRef={triggerRef} onClose={() => setCartPopoverOpen(false)} />}
    </div>
  );
}

function DesktopHeaderBar({ categoriesRef }: { categoriesRef: React.RefObject<HTMLButtonElement | null> }) {
  const { categoriesDrawerOpen, setCategoriesDrawerOpen } = useApp();
  const { Search } = useHeaderSlots();
  const { t } = useI18n();

  return (
    <header className="eneba-header eneba-desktop-only" style={{ position: 'relative', zIndex: 65 }}>
      <div className="eneba-header-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, flex: 1, minWidth: 0 }}>
          <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
            <EnebaLogo width={155} height={48} />
          </Link>
          {Search ? <Search /> : <div style={{ flex: 1, maxWidth: 550 }} />}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-10)', position: 'relative', minWidth: 160, justifyContent: 'flex-end', flexShrink: 0 }}>
          <DesktopLocaleButton />
          <Link to="/wishlist" aria-label={t('header.wishlist')} className="eneba-icon-btn" style={{ position: 'relative', width: 32, height: 32 }}>
            <HeartIcon size={22} />
          </Link>
          <DesktopCartControl />
          <DesktopAccountControl />
        </div>
      </div>

      <DesktopNavBar
        categoriesOpen={categoriesDrawerOpen}
        categoriesRef={categoriesRef}
        onToggleCategories={() => setCategoriesDrawerOpen(!categoriesDrawerOpen)}
        t={t}
      />
    </header>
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
    avatarMenuOpen,
    setCategoriesDrawerOpen,
    setCartPopoverOpen,
    setAvatarMenuOpen,
  } = useApp();
  const { count: cartCount } = useCart();
  const { state: auth, signOut } = useSession();
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const mobileAccountRef = useRef<HTMLButtonElement>(null);
  const desktopCategoriesRef = useRef<HTMLButtonElement>(null);
  const mobileCategoriesRef = useRef<HTMLButtonElement>(null);
  const me = auth.status === 'signedIn' ? auth.user : null;

  useEffect(() => {
    setCartPopoverOpen(false);
    setAvatarMenuOpen(false);
  }, [isMobile, setCartPopoverOpen, setAvatarMenuOpen]);

  useEffect(() => {
    if (!me) setAvatarMenuOpen(false);
  }, [me, setAvatarMenuOpen]);

  const handleSignOut = () => {
    setAvatarMenuOpen(false);
    void signOut();
  };
  const selectMenuPath = (path: string) => {
    setAvatarMenuOpen(false);
    navigate(path);
  };

  return (
    <>
      <a href="#main-content" className="eneba-skip-link">{t('common.skipToContent')}</a>
      {!isMobile && <DesktopHeaderBar categoriesRef={desktopCategoriesRef} />}

      <MobileHeaderBar
        authStatus={auth.status}
        me={me}
        cartCount={cartCount}
        avatarMenuOpen={avatarMenuOpen}
        categoriesRef={mobileCategoriesRef}
        accountTriggerRef={mobileAccountRef}
        onOpenCategories={() => setCategoriesDrawerOpen(true)}
        onAccountClick={() => (me ? setAvatarMenuOpen(true) : navigate(loginTo))}
        t={t}
      />

      <CategorySidePanel
        open={categoriesDrawerOpen}
        triggerRef={isMobile ? mobileCategoriesRef : desktopCategoriesRef}
        onClose={() => setCategoriesDrawerOpen(false)}
      />

      {isMobile && avatarMenuOpen && me && (
        <MobileAvatarDrawer
          me={me}
          totalWallet={topupBalance + bonusBalance}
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
