import { Link, useNavigate } from '@/shared/i18n/router';
import { useCart } from '../cart/cart';
import { formatCents } from '../money/money';
import { useI18n } from '../i18n/i18n';
import { displayName, initials, useSession } from '../session/session';
import { useApp } from '../state/AppContext';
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

export function StoreHeader() {
  const navigate = useNavigate();
  const {
    topupBalance,
    bonusBalance,
    isHeaderLoading,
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
  const me = auth.status === 'signedIn' ? auth.user : null;
  const handleSignOut = () => {
    setAvatarMenuOpen(false);
    void signOut();
  };

  const totalWallet = topupBalance + bonusBalance;
  const cartSubtotalCents = cart.reduce((sum, i) => sum + i.unitPriceCents * i.quantity, 0);

  return (
    <>
      <header className="eneba-header eneba-desktop-only" style={{ position: 'relative', zIndex: 40 }}>
        <div className="eneba-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 28, flex: 1 }}>
            <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
              <EnebaLogo width={155} height={48} />
            </Link>

            {Search ? <Search /> : <div style={{ flex: 1, maxWidth: 550 }} />}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-10)', position: 'relative', minWidth: 160, justifyContent: 'flex-end' }}>
            {isHeaderLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 34, width: 34 }}>
                <div className="eneba-spinner" aria-label={t('header.loadingAccount')} />
              </div>
            ) : (
              <>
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
                  }}
                >
                  <img src="/assets/0d979506.svg" alt="LT" style={{ width: 18, height: 14, borderRadius: 999, objectFit: 'cover' }} />
                  <span>{t('header.localeShort', { language: t(lang === 'lt' ? 'language.lt' : 'language.en') })}</span>
                </button>

            <Link to="/wishlist" aria-label={t('header.wishlist')} className="eneba-icon-btn" style={{ position: 'relative', width: 32, height: 32 }}>
              <HeartIcon size={22} />
            </Link>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label={t('header.cart')}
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

              {cartPopoverOpen && (
                <div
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
                      onClick={() => setCartPopoverOpen(false)}
                      aria-label={t('common.close')}
                      style={{ background: 'transparent', border: 'none', color: 'var(--color-text)', fontWeight: 800 }}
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
                              onClick={() => removeFromCart(item.productId)}
                              aria-label={t('header.removeItem', { title: item.title })}
                              style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 12 }}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--color-border-subtle)' }}>
                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{t('header.subtotal')}</span>
                        <span style={{ fontSize: 18, fontWeight: 800 }}>{formatCents(cartSubtotalCents)}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="eneba-btn-outline"
                          style={{ flex: 1, height: 38, fontSize: 13 }}
                          onClick={() => {
                            setCartPopoverOpen(false);
                            navigate('/cart');
                          }}
                        >
                          {t('header.viewCart')}
                        </button>
                        <button
                          type="button"
                          className="eneba-btn-primary"
                          style={{ flex: 1, height: 38, fontSize: 13 }}
                          onClick={() => {
                            setCartPopoverOpen(false);
                            navigate('/checkout');
                          }}
                        >
                          {t('header.checkout')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {auth.status === 'loading' ? (
              <div aria-hidden="true" style={{ width: 38, height: 38 }} />
            ) : !me ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-13)', fontWeight: 800 }}>
                <UserIcon size={18} />
                <Link to="/login" style={{ color: 'var(--color-text)', textDecoration: 'none' }}>{t('header.login')}</Link>
              </div>
            ) : (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  aria-label={t('header.accountMenu')}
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
                  <div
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

                    {[
                      { id: 'wishlist', label: t('header.menu.wishlist'), path: '/wishlist', icon: <HeartIcon size={18} /> },
                      { id: 'account', label: t('header.menu.account'), path: '/account', icon: <UserIcon size={18} /> },
                      { id: 'settings', label: t('header.menu.settings'), path: '/settings', icon: <SettingsCogIcon size={18} /> },
                      { id: 'balance', label: t('header.menu.balance'), path: '/wallet', icon: <WalletIcon size={18} />, badge: `€${totalWallet.toFixed(2)}` },
                      { id: 'enebium', label: t('header.menu.enebium'), path: '/enebium', icon: <GemIcon size={18} /> },
                      { id: 'cashback', label: t('header.menu.cashback'), path: '/wallet', icon: <CashbackPlusIcon size={18} /> },
                      { id: 'orders', label: t('header.menu.orders'), path: '/orders', icon: <CartIcon size={18} /> },
                      { id: 'keys', label: t('header.menu.keys'), path: '/orders', icon: <GamepadIcon size={18} /> },
                    ].map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          navigate(row.path);
                        }}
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
                      onClick={handleSignOut}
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
                )}
              </div>
            )}
              </>
            )}
          </div>
        </div>

        <nav className="eneba-nav-bar">
          <div className="eneba-nav-inner">
            <button
              type="button"
              onClick={() => setCategoriesDrawerOpen(!categoriesDrawerOpen)}
              className={`eneba-nav-link ${categoriesDrawerOpen ? 'eneba-nav-link--active' : ''}`}
              style={{ background: categoriesDrawerOpen ? 'var(--color-bg-card)' : 'transparent', border: 'none' }}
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
      </header>

      {/* Mobile Header (<= 860px) */}
      <header
        className="eneba-mobile-only"
        style={{
          width: '100%',
          height: 60,
          backgroundColor: 'var(--color-bg-primary)',
          padding: '0 12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--color-border-subtle)',
          position: 'relative',
          zIndex: 40,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            aria-label={t('header.categoriesMenu')}
            onClick={() => setCategoriesDrawerOpen(true)}
            style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <MenuIcon size={22} />
          </button>
          <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center' }}>
            <EnebaLogo width={102} height={32} />
          </Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Link to="/store" aria-label={t('header.search')} style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SearchIcon size={20} />
          </Link>
          <Link to="/wishlist" aria-label={t('header.wishlist')} style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <HeartIcon size={20} />
          </Link>
          <Link to="/cart" aria-label={t('header.cart')} style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <CartIcon size={20} />
            {cartCount > 0 && (
              <span style={{ position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, borderRadius: 999, backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {cartCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            aria-label={t('header.accountMenu')}
            onClick={() => (me ? setAvatarMenuOpen(true) : navigate('/login'))}
            style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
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

      {/* Slide-out Multi-Level Categories Side Panel */}
      <CategorySidePanel open={categoriesDrawerOpen} onClose={() => setCategoriesDrawerOpen(false)} />

      {/* Full-Screen Mobile Authenticated Avatar Drawer */}
      {avatarMenuOpen && me && (
        <div
          className="eneba-mobile-only"
          style={{ position: 'fixed', inset: 0, backgroundColor: '#290e67', zIndex: 110, flexDirection: 'column', overflowY: 'auto', color: '#fff' }}
        >
          <div style={{ height: 60, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border-subtle)' }}>
            <EnebaLogo width={100} height={31} />
            <button type="button" aria-label={t('common.close')} onClick={() => setAvatarMenuOpen(false)} style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', fontSize: 18, fontWeight: 800 }}>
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
          {[
            { id: 'wishlist', label: t('header.menu.wishlist'), path: '/wishlist' },
            { id: 'account', label: t('header.menu.account'), path: '/account' },
            { id: 'balance', label: t('header.menu.balance'), path: '/wallet', badge: `€${totalWallet.toFixed(2)}` },
            { id: 'enebium', label: t('header.menu.enebium'), path: '/enebium' },
            { id: 'orders', label: t('header.menu.orders'), path: '/orders' },
            { id: 'keys', label: t('header.menu.keys'), path: '/orders' },
            { id: 'settings', label: t('header.menu.settings'), path: '/settings' },
          ].map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => {
                setAvatarMenuOpen(false);
                navigate(row.path);
              }}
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
              <span>{row.label}</span>
              {row.badge && <span style={{ color: 'var(--color-cashback)', fontWeight: 800 }}>{row.badge}</span>}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSignOut}
            style={{ height: 54, padding: '0 20px', background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 15, fontWeight: 800, textAlign: 'left' }}
          >
            {t('header.logout')}
          </button>
        </div>
      )}
    </>
  );
}
