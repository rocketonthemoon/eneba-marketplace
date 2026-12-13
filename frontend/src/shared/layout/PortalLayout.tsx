import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { initials, useSession } from '../session/session';
import { useApp } from '../state/AppContext';
import { useIsMobile } from '../ui/useIsMobile';
import { DesktopAvatarPopover, MobileAvatarDrawer } from './AccountMenu';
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

function PortalTopbar() {
  const { state: auth, signIn, signOut } = useSession();
  const { topupBalance, bonusBalance } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);
  const avatarBtnRef = useRef<HTMLButtonElement>(null);
  const me = auth.status === 'signedIn' ? auth.user : null;
  const { t } = useI18n();
  const totalWallet = topupBalance + bonusBalance;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search, isMobile]);

  useEffect(() => {
    if (!me) setMenuOpen(false);
  }, [me]);

  const handleSelectPath = (path: string) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleSignOut = () => {
    setMenuOpen(false);
    void signOut();
  };

  return (
    <header className="eneba-portal-topbar">
      <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
        <EnebaLogo width={118} height={36} />
      </Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
        {auth.status === 'loading' ? null : me ? (
          <>
            <span className="eneba-desktop-only" style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{me.email}</span>
            <button
              ref={avatarBtnRef}
              type="button"
              aria-label={t('header.accountMenu')}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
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
            </button>
            {menuOpen && !isMobile && (
              <DesktopAvatarPopover
                me={me}
                totalWallet={totalWallet}
                triggerRef={avatarBtnRef}
                onClose={() => setMenuOpen(false)}
                onSelectPath={handleSelectPath}
                onSignOut={handleSignOut}
                t={t}
              />
            )}
            {menuOpen && isMobile && (
              <MobileAvatarDrawer
                me={me}
                totalWallet={totalWallet}
                triggerRef={avatarBtnRef}
                onClose={() => setMenuOpen(false)}
                onSelectPath={handleSelectPath}
                onSignOut={handleSignOut}
                t={t}
              />
            )}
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
  );
}

function PortalMobileNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();
  const navRef = useRef<HTMLElement>(null);

  const items = [
    { id: 'overview', path: '/account', label: t('portal.overview') },
    { id: 'balance', path: '/wallet', label: t('portal.balance') },
    { id: 'orders', path: '/orders', label: t('portal.orders') },
    { id: 'keys', path: '/keys', label: t('portal.keys') },
    { id: 'settings', path: '/settings', label: t('portal.settings') },
  ];

  useEffect(() => {
    const activeBtn = navRef.current?.querySelector<HTMLButtonElement>('[aria-current="page"]');
    activeBtn?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [location.pathname]);

  return (
    <nav
      ref={navRef}
      aria-label={t('portal.myAccount')}
      className="eneba-mobile-only"
      style={{
        backgroundColor: 'var(--color-portal-sidebar)',
        padding: '8px 12px',
        gap: 6,
        overflowX: 'auto',
        flexWrap: 'nowrap',
      }}
    >
      {items.map((item) => {
        const active = location.pathname === item.path;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => navigate(item.path)}
            style={{
              minHeight: 44,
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
    </nav>
  );
}

interface SidebarSectionHeader {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  expanded: boolean;
  onToggle: () => void;
}

function PortalSidebarSection({ header, children }: { header: SidebarSectionHeader; children: React.ReactNode }) {
  return (
    <div style={{ backgroundColor: header.expanded ? 'var(--color-portal-sidebar-active)' : 'transparent' }}>
      <button
        type="button"
        aria-expanded={header.expanded}
        onClick={header.onToggle}
        className={`eneba-portal-nav-item ${header.active ? 'eneba-portal-nav-item--active' : ''}`}
        style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {header.icon}
          <span>{header.label}</span>
        </div>
        <AccordionChevron expanded={header.expanded} />
      </button>
      {header.expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 8 }}>
          {children}
        </div>
      )}
    </div>
  );
}

function SubnavLink({ to, active, label }: { to: string; active: boolean; label: string }) {
  return (
    <Link to={to} className={`eneba-portal-subnav-item ${active ? 'eneba-portal-subnav-item--active' : ''}`}>
      {label}
    </Link>
  );
}

type PortalTabPath = '/wallet' | '/settings';

function makeTabMatcher(pathname: string, currentTab: string | null) {
  return (targetPath: PortalTabPath, tab: string, defaultTab = false): boolean => {
    if (pathname !== targetPath) return false;
    if (currentTab === tab) return true;
    return defaultTab && !currentTab;
  };
}

function initialOpenGroups(pathname: string): Record<PortalGroupKey, boolean> {
  return {
    account: pathname === '/account',
    balance: pathname === '/wallet',
    settings: pathname === '/settings',
  };
}

function mergeOpenGroups(prev: Record<PortalGroupKey, boolean>, pathname: string): Record<PortalGroupKey, boolean> {
  return {
    account: pathname === '/account' ? true : prev.account,
    balance: pathname === '/wallet' ? true : prev.balance,
    settings: pathname === '/settings' ? true : prev.settings,
  };
}

function PortalDesktopSidebar() {
  const location = useLocation();
  const { t } = useI18n();
  const currentTab = new URLSearchParams(location.search).get('tab');

  const [openGroups, setOpenGroups] = useState<Record<PortalGroupKey, boolean>>(() => initialOpenGroups(location.pathname));

  useEffect(() => {
    setOpenGroups((prev) => mergeOpenGroups(prev, location.pathname));
  }, [location.pathname]);

  const toggleGroup = (key: PortalGroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const matchTab = makeTabMatcher(location.pathname, currentTab);
  const isWalletTab = (tab: string, defaultTab = false) => matchTab('/wallet', tab, defaultTab);
  const isSettingsTab = (tab: string, defaultTab = false) => matchTab('/settings', tab, defaultTab);

  return (
    <aside className="eneba-portal-sidebar eneba-desktop-only" style={{ flexDirection: 'column' }}>
      <PortalSidebarSection
        header={{
          icon: <UserIcon size={18} />,
          label: t('portal.myAccount'),
          active: location.pathname === '/account',
          expanded: openGroups.account,
          onToggle: () => toggleGroup('account'),
        }}
      >
        <SubnavLink to="/account" active={location.pathname === '/account'} label={t('portal.overview')} />
        <SubnavLink to="/settings?tab=security" active={isSettingsTab('security')} label={t('portal.loginHistory')} />
      </PortalSidebarSection>

      <PortalSidebarSection
        header={{
          icon: <WalletIcon size={18} />,
          label: t('portal.balance'),
          active: location.pathname === '/wallet',
          expanded: openGroups.balance,
          onToggle: () => toggleGroup('balance'),
        }}
      >
        <SubnavLink to="/wallet?tab=overview" active={isWalletTab('overview', true)} label={t('portal.walletOverview')} />
        <SubnavLink to="/wallet?tab=transactions" active={isWalletTab('transactions')} label={t('portal.transactions')} />
        <SubnavLink to="/wallet?tab=cashback" active={isWalletTab('cashback')} label={t('portal.cashback')} />
        <SubnavLink to="/wallet?tab=giftcard" active={isWalletTab('giftcard')} label={t('portal.redeemGiftCard')} />
      </PortalSidebarSection>

      <Link to="/orders" className={`eneba-portal-nav-item ${location.pathname === '/orders' ? 'eneba-portal-nav-item--active' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CartIcon size={18} />
          <span>{t('portal.orders')}</span>
        </div>
      </Link>

      <Link to="/keys" className={`eneba-portal-nav-item ${location.pathname === '/keys' ? 'eneba-portal-nav-item--active' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <GamepadIcon size={18} />
          <span>{t('portal.keys')}</span>
        </div>
      </Link>

      <PortalSidebarSection
        header={{
          icon: <SettingsCogIcon size={18} />,
          label: t('portal.settings'),
          active: location.pathname === '/settings',
          expanded: openGroups.settings,
          onToggle: () => toggleGroup('settings'),
        }}
      >
        <SubnavLink to="/settings?tab=details" active={isSettingsTab('details', true)} label={t('portal.personalInfo')} />
        <SubnavLink to="/settings?tab=linked" active={isSettingsTab('linked')} label={t('portal.connectedApps')} />
        <SubnavLink to="/settings?tab=security" active={isSettingsTab('security')} label={t('portal.mfa')} />
        <SubnavLink to="/settings?tab=notifications" active={isSettingsTab('notifications')} label={t('portal.notifications')} />
      </PortalSidebarSection>

      <div style={{ marginTop: 'auto', padding: '16px 20px' }}>
        <Link to="/" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-cashback)', textDecoration: 'none' }}>
          {t('portal.backToMarketplace')}
        </Link>
      </div>
    </aside>
  );
}

export function PortalLayout({ breadcrumb, children }: { breadcrumb: string; children: React.ReactNode }) {
  const { t } = useI18n();

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-portal-bg)', color: 'var(--color-portal-text)' }}>
      <a href="#main-content" className="eneba-skip-link">{t('common.skipToContent')}</a>
      <PortalTopbar />
      <PortalMobileNav />

      <div style={{ flex: 1, display: 'flex', alignItems: 'stretch', width: '100%' }}>
        <PortalDesktopSidebar />

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <main id="main-content" tabIndex={-1} className="eneba-portal-main" style={{ width: '100%', maxWidth: 1160, padding: '24px 32px 48px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>{breadcrumb}</span>
            {children}
          </main>

          <footer className="eneba-portal-footer">
            <span style={{ fontSize: 11, color: 'var(--color-portal-muted)' }}>
              {t('footer.copyright', { year: new Date().getFullYear() })}
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
}
