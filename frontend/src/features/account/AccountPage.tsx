import type { ReactNode } from 'react';
import { useI18n } from '@/shared/i18n/i18n';
import { Link } from '@/shared/i18n/router';
import { formatDate } from '@/shared/i18n/translate';
import { displayName, initials, type User } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { PortalLayout } from '@/shared/layout/PortalLayout';
import { MaintenanceZone } from '@/shared/ui/MaintenanceZone';
import { AccountError, AccountLoading, portalMuted } from './AccountStatus';
import { useAccount } from './useAccount';

const cardHeader = { padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)' } as const;
const cardTitle = { fontSize: 13, fontWeight: 800, letterSpacing: '0.4px', color: 'var(--color-portal-text)', margin: 0 } as const;
const textLink = { fontSize: 13, fontWeight: 800, color: '#4618AC', textDecoration: 'none' } as const;

/** /account (US-6.1): the buyer's profile at a glance, from GET /api/account. */
export function AccountOverviewPage() {
  const { account, retry } = useAccount();
  const { t } = useI18n();

  return (
    <PortalLayout breadcrumb={t('account.breadcrumb')}>
      <h1 className="eneba-portal-h1">{t('account.overview')}</h1>
      {account.kind === 'loading' && <AccountLoading />}
      {account.kind === 'error' && <AccountError onRetry={retry} />}
      {account.kind === 'ready' && (
        <div style={{ width: '100%', maxWidth: 1100, display: 'flex', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 'min(300px, 100%)', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <ProfileCard user={account.user} />
            <BalanceCard />
          </div>
          <div className="eneba-sidebar-col" style={{ width: 360, flexShrink: 0 }}>
            <div className="eneba-portal-card">
              <div style={cardHeader}>
                <h2 style={cardTitle}>{t('account.orders')}</h2>
              </div>
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={portalMuted}>{t('account.ordersHint')}</span>
                <Link to="/orders" style={textLink}>{t('account.viewOrders')}</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}

function Avatar({ user }: { user: User }) {
  const size = { width: 56, height: 56, borderRadius: 999, flexShrink: 0 } as const;
  if (user.avatarUrl) {
    return <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" style={{ ...size, objectFit: 'cover' }} data-testid="avatar" />;
  }
  return (
    <div
      data-testid="avatar"
      style={{
        ...size,
        backgroundColor: 'var(--color-bg-tile)',
        border: '2px solid var(--color-cashback)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 18,
        fontWeight: 800,
        color: '#fff',
      }}
    >
      {initials(user)}
    </div>
  );
}

function ProfileRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '12px 24px', borderBottom: '1px solid var(--color-portal-divider)' }}>
      <span style={portalMuted}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-portal-text)', textAlign: 'right', overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  );
}

function ProfileCard({ user }: { user: User }) {
  const { lang, t } = useI18n();
  const joined = formatDate(user.createdAt, lang);
  return (
    <div className="eneba-portal-card" data-testid="profile-card">
      <div style={cardHeader}>
        <h2 style={cardTitle}>{t('account.profile')}</h2>
      </div>
      <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <Avatar user={user} />
          <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-portal-text)', overflowWrap: 'anywhere' }}>
            {user.fullName || displayName(user)}
          </span>
        </div>
        <Link to="/settings?tab=details" style={textLink}>{t('account.editDetails')}</Link>
      </div>
      <ProfileRow label={t('account.username')}>
        {user.username ?? <Link to="/settings?tab=details" style={textLink}>{t('account.setUsername')}</Link>}
      </ProfileRow>
      <ProfileRow label={t('account.email')}>{user.email}</ProfileRow>
      {joined && <ProfileRow label={t('account.memberSince')}>{joined}</ProfileRow>}
    </div>
  );
}

/** The prototype's wallet balances: out of the MVP, so view-only (project-structure.md §4). */
function BalanceCard() {
  const { topupBalance, bonusBalance } = useApp();
  return (
    <MaintenanceZone>
      <div className="eneba-portal-card">
        <div style={{ padding: '22px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h2 style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.4px', color: 'var(--color-portal-text)', margin: 0 }}>TOTAL BALANCE</h2>
            <span style={{ fontSize: 28, fontWeight: 800, lineHeight: '34px', color: 'var(--color-portal-balance)' }}>
              &euro;{(topupBalance + bonusBalance).toFixed(2)}
            </span>
          </div>
          <Link
            to="/wallet"
            style={{
              display: 'inline-flex',
              height: 36,
              padding: '0 16px',
              border: '1px solid var(--color-portal-purple)',
              color: 'var(--color-portal-purple)',
              fontSize: 12,
              fontWeight: 800,
              alignItems: 'center',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Account overview
          </Link>
        </div>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', justifyContent: 'space-between', gap: 16 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-portal-text)' }}>TOP-UP BALANCE</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-portal-text)' }}>&euro;{topupBalance.toFixed(2)}</span>
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', justifyContent: 'space-between', gap: 16 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-portal-text)' }}>BONUS</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-portal-text)' }}>&euro;{bonusBalance.toFixed(2)}</span>
        </div>
      </div>
    </MaintenanceZone>
  );
}
