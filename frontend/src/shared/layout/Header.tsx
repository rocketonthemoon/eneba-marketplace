import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { displayName, initials, useSession } from '../session/session';
import { useApp } from '../state/AppContext';
import { CategorySidePanel } from './CategorySidePanel';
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
  UserIcon,
  WalletIcon,
} from '../ui/EnebaIcons';

export function StoreHeader() {
  const navigate = useNavigate();
  const {
    products,
    user,
    profileCompletionPct,
    cart,
    wishlistIds,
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
    removeFromCart,
  } = useApp();
  const { state: auth, signOut } = useSession();
  const me = auth.status === 'signedIn' ? auth.user : null;
  const handleSignOut = () => {
    setAvatarMenuOpen(false);
    void signOut();
  };

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const totalWallet = topupBalance + bonusBalance;
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  const searchMatches = query.trim()
    ? products.filter((p) => p.title.toLowerCase().includes(query.toLowerCase())).slice(0, 4)
    : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigate(`/store${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
  };

  return (
    <>
      <header className="eneba-header eneba-desktop-only" style={{ position: 'relative', zIndex: 40 }}>
        <div className="eneba-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 28, flex: 1 }}>
            <Link to="/" aria-label="Eneba Home" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
              <EnebaLogo width={155} height={48} />
            </Link>

            <form onSubmit={handleSearchSubmit} style={{ position: 'relative', flex: 1, maxWidth: 550 }}>
              <div
                className={`eneba-search-box ${searchFocused ? 'eneba-search-box--focused' : ''}`}
                style={{ width: '100%' }}
              >
                <SearchIcon size={20} style={{ color: 'var(--color-text)' }} />
                <input
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search for games, top-ups and more"
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--color-text)',
                    fontFamily: 'var(--font-sans)',
                    fontSize: 'var(--fs-16)',
                    fontWeight: 600,
                  }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    style={{ background: 'transparent', border: 'none', color: 'var(--color-text-muted)', fontSize: 16 }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {searchFocused && searchMatches.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: 59,
                    left: 0,
                    right: 0,
                    backgroundColor: 'var(--color-bg-card)',
                    border: '1px solid var(--color-yellow)',
                    boxShadow: 'var(--shadow-dropdown)',
                    zIndex: 60,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  {searchMatches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={() => {
                        setSearchFocused(false);
                        navigate(`/product/${p.slug}`);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '10px 14px',
                        backgroundColor: 'transparent',
                        border: 'none',
                        borderBottom: '1px solid var(--color-border-subtle)',
                        color: 'var(--color-text)',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <img src={p.coverUrl} alt={p.title} style={{ width: 32, height: 42, objectFit: 'cover' }} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                          <span style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {p.title}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--color-teal)' }}>
                            {p.region} · {p.platform}
                          </span>
                        </div>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-yellow)', flexShrink: 0 }}>
                        €{p.price.toFixed(2)}
                      </span>
                    </button>
                  ))}
                  <button
                    type="submit"
                    style={{
                      padding: '10px 14px',
                      backgroundColor: 'var(--color-bg-section-alt)',
                      border: 'none',
                      color: 'var(--color-yellow)',
                      fontSize: 12,
                      fontWeight: 800,
                      textAlign: 'center',
                    }}
                  >
                    See all results for “{query}” →
                  </button>
                </div>
              )}
            </form>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-10)', position: 'relative', minWidth: 160, justifyContent: 'flex-end' }}>
            {isHeaderLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 34, width: 34 }}>
                <div className="eneba-spinner" aria-label="Loading account menu" />
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setLocaleModalOpen(true)}
                  aria-label="Region, Language and Currency"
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
                  <span>{user.language} | {user.currency}</span>
                </button>

            <Link to="/wishlist" aria-label="Wishlist" className="eneba-icon-btn" style={{ position: 'relative', width: 32, height: 32 }}>
              <HeartIcon size={22} filled={wishlistIds.length > 0} style={{ color: wishlistIds.length > 0 ? 'var(--color-text)' : 'var(--color-text)' }} />
              {wishlistIds.length > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -4,
                    minWidth: 16,
                    height: 16,
                    borderRadius: 999,
                    backgroundColor: 'var(--color-danger)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                  }}
                >
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label="Cart"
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
                    <span style={{ fontSize: 'var(--fs-14)', fontWeight: 800 }}>My shopping cart ({cartCount})</span>
                    <button
                      type="button"
                      onClick={() => setCartPopoverOpen(false)}
                      style={{ background: 'transparent', border: 'none', color: 'var(--color-text)', fontWeight: 800 }}
                    >
                      ✕
                    </button>
                  </div>
                  {cart.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center', padding: '12px 0' }}>
                      Your shopping cart is empty
                    </span>
                  ) : (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
                        {cart.map((item) => (
                          <div
                            key={`${item.productId}-${item.offerId}`}
                            style={{ display: 'flex', alignItems: 'center', gap: 10, backgroundColor: 'var(--color-bg-section-alt)', padding: 8 }}
                          >
                            <img src={item.coverUrl} alt={item.title} style={{ width: 38, height: 50, objectFit: 'cover' }} />
                            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {item.title}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                                {item.region} · Qty {item.quantity}
                              </span>
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 800 }}>€{(item.unitPrice * item.quantity).toFixed(2)}</span>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.productId, item.offerId)}
                              style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 12 }}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--color-border-subtle)' }}>
                        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Subtotal</span>
                        <span style={{ fontSize: 18, fontWeight: 800 }}>€{cartSubtotal.toFixed(2)}</span>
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
                          View cart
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
                          Checkout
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
                <Link to="/login" style={{ color: 'var(--color-text)', textDecoration: 'none' }}>Log in</Link>
              </div>
            ) : (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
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

                    <button
                      type="button"
                      onClick={() => {
                        setAvatarMenuOpen(false);
                        navigate('/settings');
                      }}
                      style={{
                        padding: '14px 20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'transparent',
                        border: 'none',
                        borderBottom: '1px solid var(--color-border-subtle)',
                        color: '#fff',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 800 }}>Complete your profile ({profileCompletionPct}%)</span>
                        <div style={{ width: '100%', height: 7, backgroundColor: 'rgba(255,255,255,0.2)' }}>
                          <div style={{ width: `${profileCompletionPct}%`, height: 7, backgroundColor: 'var(--color-yellow)' }} />
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Click to finish setup in Settings</span>
                      </div>
                      <span style={{ marginLeft: 8, fontWeight: 800 }}>›</span>
                    </button>

                    {[
                      { label: 'Wishlist', path: '/wishlist', icon: <HeartIcon size={18} /> },
                      { label: 'My account', path: '/account', icon: <UserIcon size={18} /> },
                      { label: 'Balance', path: '/wallet', icon: <WalletIcon size={18} />, badge: `€${totalWallet.toFixed(2)}` },
                      { label: 'Enebium', path: '/enebium', icon: <GemIcon size={18} /> },
                      { label: 'Cashback', path: '/wallet', icon: <CashbackPlusIcon size={18} /> },
                      { label: 'Orders', path: '/orders', icon: <CartIcon size={18} /> },
                      { label: 'Keys library', path: '/orders', icon: <GamepadIcon size={18} /> },
                    ].map((row) => (
                      <button
                        key={row.label}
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
                          borderBottom: row.label === 'Wishlist' ? '1px solid var(--color-border-subtle)' : 'none',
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
                      <span>Log out</span>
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
              <span>Categories</span>
            </button>
            <Link to="/store" className="eneba-nav-link">All Products</Link>
            <Link to="/store?type=game" className="eneba-nav-link">Games</Link>
            <Link to="/store?type=giftcard" className="eneba-nav-link">Gift Cards</Link>
            <Link to="/enebium" className="eneba-nav-link">Enebium Club</Link>
            <Link to="/wallet" className="eneba-nav-link">Wallet &amp; Cashback</Link>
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
            aria-label="Categories Menu"
            onClick={() => setCategoriesDrawerOpen(true)}
            style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <MenuIcon size={22} />
          </button>
          <Link to="/" style={{ display: 'flex', alignItems: 'center' }}>
            <EnebaLogo width={102} height={32} />
          </Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Link to="/store" aria-label="Search" style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SearchIcon size={20} />
          </Link>
          <Link to="/wishlist" aria-label="Wishlist" style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <HeartIcon size={20} filled={wishlistIds.length > 0} />
          </Link>
          <Link to="/cart" aria-label="Cart" style={{ width: 44, height: 44, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <CartIcon size={20} />
            {cartCount > 0 && (
              <span style={{ position: 'absolute', top: 6, right: 4, minWidth: 16, height: 16, borderRadius: 999, backgroundColor: 'var(--color-yellow)', color: '#000', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {cartCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            aria-label="Account Menu"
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
            <button type="button" onClick={() => setAvatarMenuOpen(false)} style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', fontSize: 18, fontWeight: 800 }}>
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
            { label: 'Favorites', path: '/wishlist' },
            { label: 'My account', path: '/account' },
            { label: 'Balance', path: '/wallet', badge: `€${totalWallet.toFixed(2)}` },
            { label: 'Enebium', path: '/enebium' },
            { label: 'Orders', path: '/orders' },
            { label: 'Keys library', path: '/orders' },
            { label: 'Settings', path: '/settings' },
          ].map((row) => (
            <button
              key={row.label}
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
            Logout
          </button>
        </div>
      )}
    </>
  );
}
