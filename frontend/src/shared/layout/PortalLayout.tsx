import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { initials, useSession } from '../session/session';
import { CartIcon, EnebaLogo, GamepadIcon, SettingsCogIcon, UserIcon, WalletIcon } from '../ui/EnebaIcons';

type PortalGroupKey = 'account' | 'balance' | 'settings';

function AccordionChevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        width: 14,
        height: 14,
        transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
        transition: 'transform 160ms ease',
        flexShrink: 0,
      }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function PortalLayout({ breadcrumb, children }: { breadcrumb: string; children: React.ReactNode }) {
  const { state: auth, signIn } = useSession();
  const me = auth.status === 'signedIn' ? auth.user : null;
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [openGroups, setOpenGroups] = useState<Record<PortalGroupKey, boolean>>({
    account: location.pathname === '/account',
    balance: location.pathname === '/wallet',
    settings: location.pathname === '/settings',
  });

  useEffect(() => {
    setOpenGroups((prev) => ({
      account: location.pathname === '/account' ? true : prev.account,
      balance: location.pathname === '/wallet' ? true : prev.balance,
      settings: location.pathname === '/settings' ? true : prev.settings,
    }));
  }, [location.pathname]);

  const toggleGroup = (key: PortalGroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const currentSearch = new URLSearchParams(location.search);
  const currentTab = currentSearch.get('tab');

  const mobileNavItems = [
    { id: 'overview', path: '/account', label: t('portal.overview'), icon: <UserIcon size={18} /> },
    { id: 'balance', path: '/wallet', label: t('portal.balance'), icon: <WalletIcon size={18} /> },
    { id: 'orders', path: '/orders', label: t('portal.orders'), icon: <CartIcon size={18} /> },
    { id: 'keys', path: '/orders', label: t('portal.keys'), icon: <GamepadIcon size={18} /> },
    { id: 'settings', path: '/settings', label: t('portal.settings'), icon: <SettingsCogIcon size={18} /> },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-portal-bg)', color: 'var(--color-portal-text)' }}>
      {/* Clean Portal Topbar matching my.eneba.com */}
      <header className="eneba-portal-topbar">
        <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
          <EnebaLogo width={118} height={36} />
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {auth.status === 'loading' ? null : me ? (
            <>
              <span className="eneba-desktop-only" style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{me.email}</span>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: 'var(--color-bg-tile)',
                  border: '2px solid var(--color-cashback)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#fff',
                }}
              >
                {initials(me)}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => signIn()}
              className="eneba-btn-primary"
              style={{ width: 'auto', height: 36, padding: '0 14px', fontSize: 12 }}
            >
              {t('signIn.google')}
            </button>
          )}
        </div>
      </header>

      {/* Mobile Portal Nav Strip */}
      <div
        className="eneba-mobile-only"
        style={{
          backgroundColor: 'var(--color-portal-sidebar)',
          padding: '8px 12px',
          gap: 6,
          overflowX: 'auto',
          flexWrap: 'nowrap',
        }}
      >
        {mobileNavItems.map((item) => {
          const active = location.pathname === item.path && item.id !== 'keys';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              style={{
                height: 40,
                padding: '0 12px',
                border: 'none',
                backgroundColor: active ? 'var(--color-yellow)' : 'var(--color-portal-sidebar-active)',
                color: active ? '#000' : '#fff',
                fontSize: 12,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Main Portal Body */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'stretch', width: '100%' }}>
        <aside className="eneba-portal-sidebar eneba-desktop-only" style={{ flexDirection: 'column' }}>
          {/* Group 1: My account */}
          <div style={{ backgroundColor: openGroups.account ? 'var(--color-portal-sidebar-active)' : 'transparent' }}>
            <button
              type="button"
              aria-expanded={openGroups.account}
              onClick={() => toggleGroup('account')}
              className={`eneba-portal-nav-item ${location.pathname === '/account' ? 'eneba-portal-nav-item--active' : ''}`}
              style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <UserIcon size={18} />
                <span>{t('portal.myAccount')}</span>
              </div>
              <AccordionChevron expanded={openGroups.account} />
            </button>
            {openGroups.account && (
              <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 8 }}>
                <Link
                  to="/account"
                  className={`eneba-portal-subnav-item ${location.pathname === '/account' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.overview')}
                </Link>
                <Link
                  to="/settings?tab=security"
                  className={`eneba-portal-subnav-item ${location.pathname === '/settings' && currentTab === 'security' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.loginHistory')}
                </Link>
              </div>
            )}
          </div>

          {/* Group 2: Balance */}
          <div style={{ backgroundColor: openGroups.balance ? 'var(--color-portal-sidebar-active)' : 'transparent' }}>
            <button
              type="button"
              aria-expanded={openGroups.balance}
              onClick={() => toggleGroup('balance')}
              className={`eneba-portal-nav-item ${location.pathname === '/wallet' ? 'eneba-portal-nav-item--active' : ''}`}
              style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <WalletIcon size={18} />
                <span>{t('portal.balance')}</span>
              </div>
              <AccordionChevron expanded={openGroups.balance} />
            </button>
            {openGroups.balance && (
              <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 8 }}>
                <Link
                  to="/wallet?tab=overview"
                  className={`eneba-portal-subnav-item ${location.pathname === '/wallet' && (!currentTab || currentTab === 'overview') ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.walletOverview')}
                </Link>
                <Link
                  to="/wallet?tab=transactions"
                  className={`eneba-portal-subnav-item ${location.pathname === '/wallet' && currentTab === 'transactions' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.transactions')}
                </Link>
                <Link
                  to="/wallet?tab=cashback"
                  className={`eneba-portal-subnav-item ${location.pathname === '/wallet' && currentTab === 'cashback' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.cashback')}
                </Link>
                <Link
                  to="/wallet?tab=giftcard"
                  className={`eneba-portal-subnav-item ${location.pathname === '/wallet' && currentTab === 'giftcard' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.redeemGiftCard')}
                </Link>
              </div>
            )}
          </div>

          {/* Orders & Keys Library */}
          <Link to="/orders" className={`eneba-portal-nav-item ${location.pathname === '/orders' ? 'eneba-portal-nav-item--active' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CartIcon size={18} />
              <span>{t('portal.orders')}</span>
            </div>
          </Link>

          <Link to="/orders" className="eneba-portal-nav-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <GamepadIcon size={18} />
              <span>{t('portal.keys')}</span>
            </div>
          </Link>

          {/* Group 3: Settings */}
          <div style={{ backgroundColor: openGroups.settings ? 'var(--color-portal-sidebar-active)' : 'transparent' }}>
            <button
              type="button"
              aria-expanded={openGroups.settings}
              onClick={() => toggleGroup('settings')}
              className={`eneba-portal-nav-item ${location.pathname === '/settings' ? 'eneba-portal-nav-item--active' : ''}`}
              style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <SettingsCogIcon size={18} />
                <span>{t('portal.settings')}</span>
              </div>
              <AccordionChevron expanded={openGroups.settings} />
            </button>
            {openGroups.settings && (
              <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 8 }}>
                <Link
                  to="/settings?tab=details"
                  className={`eneba-portal-subnav-item ${location.pathname === '/settings' && (!currentTab || currentTab === 'details') ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.personalInfo')}
                </Link>
                <Link
                  to="/settings?tab=linked"
                  className={`eneba-portal-subnav-item ${location.pathname === '/settings' && currentTab === 'linked' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.connectedApps')}
                </Link>
                <Link
                  to="/settings?tab=security"
                  className={`eneba-portal-subnav-item ${location.pathname === '/settings' && currentTab === 'security' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.mfa')}
                </Link>
                <Link
                  to="/settings?tab=notifications"
                  className={`eneba-portal-subnav-item ${location.pathname === '/settings' && currentTab === 'notifications' ? 'eneba-portal-subnav-item--active' : ''}`}
                >
                  {t('portal.notifications')}
                </Link>
              </div>
            )}
          </div>

          <div style={{ marginTop: 'auto', padding: '16px 20px' }}>
            <Link to="/" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-cashback)', textDecoration: 'none' }}>
              &larr; Back to Marketplace
            </Link>
          </div>
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <main style={{ width: '100%', maxWidth: 1160, padding: '24px 32px 48px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>{breadcrumb}</span>
            {children}
          </main>

          <footer className="eneba-portal-footer">
            <span style={{ fontSize: 11, color: 'var(--color-portal-muted)' }}>
              &copy; {new Date().getFullYear()} Eneba Marketplace. All rights reserved.
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
}
