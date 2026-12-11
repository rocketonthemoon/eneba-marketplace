import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../shared/state/AppContext';
import { PortalLayout } from '../../shared/layout/PortalLayout';
import { MaintenanceZone } from '../../shared/ui/MaintenanceZone';
import {
  CopyIcon,
  KeyIcon,
  LockIcon,
  SearchIcon,
  WalletIcon,
} from '../../shared/ui/EnebaIcons';

export function AccountOverviewPage() {
  const {
    user,
    profileCompletionPct,
    topupBalance,
    bonusBalance,
    orders,
    transferBonusToWallet,
    signInWithGoogle,
    showToast,
  } = useApp();

  if (!user.signedIn) {
    return (
      <PortalLayout breadcrumb="My account › Overview">
        <h1 className="eneba-portal-h1">OVERVIEW</h1>
        <div className="eneba-portal-card" style={{ padding: 36, textAlign: 'center', maxWidth: 640 }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-portal-text)', margin: 0 }}>
            Sign in to view your Eneba Portal
          </h2>
          <p style={{ marginTop: 10, fontSize: 13, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
            Manage your Eneba Wallet, access purchased digital keys, and customize security settings.
          </p>
          <div style={{ marginTop: 22, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" onClick={signInWithGoogle} className="eneba-btn-primary" style={{ width: 'auto', padding: '0 24px' }}>
              Continue with Google
            </button>
            <Link to="/login" style={{ height: 42, padding: '0 20px', border: '1px solid var(--color-portal-border)', display: 'inline-flex', alignItems: 'center', fontSize: 13, fontWeight: 800, color: 'var(--color-portal-text)', textDecoration: 'none' }}>
              Email &amp; Magic Link
            </Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  const totalBalance = topupBalance + bonusBalance;
  const completedTasks = Math.round((profileCompletionPct / 100) * 6);

  return (
    <PortalLayout breadcrumb="My account › Overview">
      <h1 className="eneba-portal-h1">OVERVIEW</h1>

      <div style={{ width: '100%', maxWidth: 1100, display: 'flex', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
        {/* Left Main Stack (PROFILE + BALANCE) matching my.eneba.com */}
        <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Card 1: PROFILE */}
          <div className="eneba-portal-card">
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)' }}>
              <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.4px', color: 'var(--color-portal-text)' }}>
                PROFILE
              </span>
            </div>

            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 999,
                    backgroundColor: 'var(--color-bg-tile)',
                    border: '2px solid var(--color-cashback)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13,
                    fontWeight: 800,
                    color: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {user.avatarInitials || 'U'}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>
                    {user.fullName || user.username}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--color-portal-muted)' }}>{user.email}</span>
                </div>
              </div>

              <Link to="/settings" aria-label="Edit profile" style={{ color: 'var(--color-portal-muted)', display: 'flex', alignItems: 'center' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
                  <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  <path d="m15 5 4 4" />
                </svg>
              </Link>
            </div>

            <Link
              to="/settings"
              style={{
                padding: '18px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                textDecoration: 'none',
              }}
            >
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-portal-text)' }}>
                  Complete your profile ({profileCompletionPct} %)
                </span>
                <div style={{ width: '100%', height: 8, backgroundColor: 'var(--color-portal-divider)', overflow: 'hidden' }}>
                  <div style={{ width: `${profileCompletionPct}%`, height: 8, backgroundColor: 'var(--color-yellow)', transition: 'width 200ms ease' }} />
                </div>
                <span style={{ fontSize: 11, color: 'var(--color-portal-muted)' }}>
                  {completedTasks} of 6 tasks completed
                </span>
              </div>
              <svg fill="none" viewBox="0 0 16 16" style={{ width: 16, height: 16, color: 'var(--color-portal-text)', flexShrink: 0 }}>
                <path d="M5.5 3.5L10.5 8l-5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>

          {/* Card 2: TOTAL BALANCE + TOP-UP + BONUS */}
          <div className="eneba-portal-card">
            <div style={{ padding: '22px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.4px', color: 'var(--color-portal-text)' }}>
                  TOTAL BALANCE
                </span>
                <span style={{ fontSize: 28, fontWeight: 800, lineHeight: '34px', color: 'var(--color-portal-balance)' }}>
                  &euro;{totalBalance.toFixed(2)}
                </span>
                <span style={{ fontSize: 12, lineHeight: '17px', color: 'var(--color-portal-muted)' }}>
                  Approximate balance calculated using the latest exchange rate.
                </span>
              </div>

              <Link
                to="/wallet"
                style={{
                  display: 'inline-flex',
                  height: 36,
                  padding: '0 16px',
                  border: '1px solid var(--color-portal-purple)',
                  backgroundColor: 'transparent',
                  color: 'var(--color-portal-purple)',
                  fontSize: 12,
                  fontWeight: 800,
                  alignItems: 'center',
                  justifyContent: 'center',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                Account overview
              </Link>
            </div>

            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-portal-text)' }}>TOP-UP BALANCE</span>
                <span style={{ fontSize: 12, color: 'var(--color-portal-muted)' }}>
                  Can only be spent on the Eneba marketplace.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-portal-text)' }}>
                  &euro;{topupBalance.toFixed(2)}
                </span>
                <Link to="/wallet" className="eneba-portal-icon-sq" aria-label="Add funds" style={{ textDecoration: 'none' }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ width: 18, height: 18 }}>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </Link>
              </div>
            </div>

            <div style={{ padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-portal-text)' }}>BONUS</span>
                <span style={{ fontSize: 12, color: 'var(--color-portal-muted)' }}>
                  Can be spent on the Eneba marketplace when transferred to top-up balance.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-portal-text)' }}>
                  &euro;{bonusBalance.toFixed(2)}
                </span>
                <button type="button" onClick={transferBonusToWallet} className="eneba-portal-icon-sq" aria-label="Transfer bonus">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar Card: RECENT PURCHASES */}
        <div className="eneba-sidebar-col" style={{ width: 360, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="eneba-portal-card">
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-portal-divider)' }}>
              <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.4px', color: 'var(--color-portal-text)' }}>
                RECENT PURCHASES
              </span>
            </div>

            <div style={{ padding: '20px 24px' }}>
              {orders.length === 0 ? (
                <div className="eneba-portal-banner">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18, flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>No purchases yet.</span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {orders.slice(0, 3).map((order) =>
                    order.items.map((item, idx) => (
                      <div key={`${order.id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: '1px solid var(--color-portal-border)' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-portal-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-portal-muted)' }}>{order.orderNumber}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(item.digitalKey);
                            showToast(`Copied key ${item.digitalKey}`);
                          }}
                          style={{ height: 28, padding: '0 8px', backgroundColor: 'var(--color-yellow)', border: 'none', fontSize: 11, fontWeight: 800, color: '#000', flexShrink: 0 }}
                        >
                          <CopyIcon size={12} color="#000" />
                        </button>
                      </div>
                    ))
                  )}
                  <Link to="/orders" style={{ fontSize: 12, fontWeight: 800, color: '#4618AC', textDecoration: 'none' }}>
                    View all orders ({orders.length}) &rarr;
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}

export function WalletPage() {
  const {
    user,
    topupBalance,
    bonusBalance,
    cashbackBalance,
    pendingCashback,
    transactions,
    topUpWallet,
    transferBonusToWallet,
    claimAllPendingCashback,
    redeemGiftCard,
    signInWithGoogle,
    showToast,
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialWalletTab = (searchParams.get('tab') as 'overview' | 'cashback' | 'transactions' | 'giftcard') || 'overview';
  const [tab, setTab] = useState<'overview' | 'cashback' | 'transactions' | 'giftcard'>(initialWalletTab);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab === 'overview' || qTab === 'cashback' || qTab === 'transactions' || qTab === 'giftcard') {
      setTab(qTab);
    }
  }, [searchParams]);
  const [topupAmount, setTopupAmount] = useState<number>(25);
  const [topupMethod, setTopupMethod] = useState<string>('Stripe Test Card (4242)');
  const [txFilter, setTxFilter] = useState<'all' | 'topup' | 'purchase' | 'cashback' | 'giftcard'>('all');
  const [giftCode, setGiftCode] = useState<string>('');
  const [giftResult, setGiftResult] = useState<{ ok: boolean; message: string } | null>(null);

  const filteredTx = useMemo(
    () => (txFilter === 'all' ? transactions : transactions.filter((t) => t.type === txFilter)),
    [transactions, txFilter],
  );

  const downloadCsv = () => {
    const header = 'ID,Type,Title,Meta,AmountEUR,Status';
    const rows = filteredTx.map((t) =>
      [t.id, t.type, `"${t.title.replace(/"/g, '""')}"`, `"${t.meta.replace(/"/g, '""')}"`, t.amount.toFixed(2), t.status].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eneba-wallet-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded wallet transactions CSV');
  };

  if (!user.signedIn) {
    return (
      <PortalLayout breadcrumb="Balance">
        <div className="eneba-portal-card" style={{ padding: 36, textAlign: 'center', maxWidth: 620 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-portal-text)' }}>Sign in to open your Eneba Wallet</h1>
          <p style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
            View top-up funds, bonus credits, cashback rewards, and gift card redemptions.
          </p>
          <button type="button" onClick={signInWithGoogle} className="eneba-btn-primary" style={{ marginTop: 20, width: 'auto', padding: '0 24px' }}>
            Continue with Google
          </button>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout breadcrumb="Balance">
      <MaintenanceZone>
      {/* Wallet Sub-Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { id: 'overview', label: 'Balance Overview' },
          { id: 'cashback', label: `Cashback (€${cashbackBalance.toFixed(2)})` },
          { id: 'transactions', label: `Transactions (${transactions.length})` },
          { id: 'giftcard', label: 'Redeem Gift Card' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              const nextTab = item.id as typeof tab;
              setTab(nextTab);
              setSearchParams({ tab: nextTab });
            }}
            style={{
              height: 38,
              padding: '0 16px',
              border: '1px solid var(--color-portal-border)',
              backgroundColor: tab === item.id ? '#4618AC' : '#fff',
              color: tab === item.id ? '#fff' : 'var(--color-portal-text)',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          {/* Balances breakdown */}
          <div className="eneba-portal-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>Wallet Breakdown</h2>
            <div style={{ padding: 16, backgroundColor: '#F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-portal-muted)' }}>Total Spendable Balance</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--color-portal-text)' }}>
                  &euro;{(topupBalance + bonusBalance).toFixed(2)}
                </div>
              </div>
              <WalletIcon size={28} color="#4618AC" />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-portal-border)', fontSize: 13, fontWeight: 700 }}>
              <span>Top-up balance</span>
              <span>&euro;{topupBalance.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--color-portal-border)', fontSize: 13, fontWeight: 700 }}>
              <span>Bonus balance</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>&euro;{bonusBalance.toFixed(2)}</span>
                {bonusBalance > 0 && (
                  <button
                    type="button"
                    onClick={transferBonusToWallet}
                    style={{
                      height: 28,
                      padding: '0 10px',
                      border: '1px solid #4618AC',
                      backgroundColor: '#fff',
                      color: '#4618AC',
                      fontSize: 11,
                      fontWeight: 800,
                    }}
                  >
                    Transfer to Top-up
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', fontSize: 13, fontWeight: 700 }}>
              <span>Cashback ready</span>
              <span style={{ color: '#059669' }}>&euro;{cashbackBalance.toFixed(2)}</span>
            </div>
          </div>

          {/* Instant Top-up form */}
          <div className="eneba-portal-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>Top up Eneba Wallet</h2>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
              Add funds instantly using Stripe Test or SEPA. Top-up funds can be combined with Cashback at checkout.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[5, 10, 25, 50, 100].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTopupAmount(amt)}
                  style={{
                    height: 36,
                    padding: '0 14px',
                    border: topupAmount === amt ? '2px solid #4618AC' : '1px solid var(--color-portal-border)',
                    backgroundColor: topupAmount === amt ? '#F3EEFF' : '#fff',
                    fontSize: 13,
                    fontWeight: 800,
                    color: 'var(--color-portal-text)',
                  }}
                >
                  &euro;{amt}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Payment provider
              <select
                value={topupMethod}
                onChange={(e) => setTopupMethod(e.target.value)}
                style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)', fontWeight: 700 }}
              >
                <option value="Stripe Test Card (4242)">Stripe Test Card (4242)</option>
                <option value="PayPal Express">PayPal Express</option>
                <option value="SEPA Instant Transfer">SEPA Instant Transfer</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => topUpWallet(topupAmount, topupMethod)}
              className="eneba-btn-primary"
              style={{ marginTop: 4 }}
            >
              Add &euro;{topupAmount.toFixed(2)} to Wallet
            </button>
          </div>
        </div>
      )}

      {tab === 'cashback' && (
        <div className="eneba-portal-card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>Eneba Cashback Program</h2>
              <p style={{ marginTop: 4, fontSize: 13, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
                Available: <strong style={{ color: '#059669' }}>&euro;{cashbackBalance.toFixed(2)}</strong> &bull; Pending:{' '}
                <strong>&euro;{pendingCashback.toFixed(2)}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={pendingCashback <= 0}
              onClick={claimAllPendingCashback}
              style={{
                height: 40,
                padding: '0 18px',
                border: 'none',
                backgroundColor: pendingCashback > 0 ? 'var(--color-cashback)' : '#E5E7EB',
                color: pendingCashback > 0 ? '#000' : '#6B7280',
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              {pendingCashback > 0 ? `Claim +€${pendingCashback.toFixed(2)} Cashback` : 'All Cashback Claimed'}
            </button>
          </div>

          <div style={{ marginTop: 20, padding: 16, backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: 12, fontWeight: 600, color: '#065F46', lineHeight: 1.6 }}>
            <strong>How Cashback &amp; Combined Wallet rules work:</strong>
            <br />
            &bull; Cashback + Wallet credits can cover up to <strong>30%</strong> of your cart subtotal on checkout (minimum <strong>&euro;10.00</strong> order).
            <br />
            &bull; Maximum new cashback earned per qualifying purchase is <strong>&euro;5.00</strong> and expires 90 days after crediting.
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="eneba-portal-card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All' },
                { id: 'topup', label: 'Top-ups' },
                { id: 'purchase', label: 'Purchases' },
                { id: 'cashback', label: 'Cashback' },
                { id: 'giftcard', label: 'Gift Cards' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTxFilter(f.id as typeof txFilter)}
                  style={{
                    height: 32,
                    padding: '0 12px',
                    border: '1px solid var(--color-portal-border)',
                    backgroundColor: txFilter === f.id ? '#4618AC' : '#fff',
                    color: txFilter === f.id ? '#fff' : 'var(--color-portal-text)',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={downloadCsv}
              style={{
                height: 34,
                padding: '0 12px',
                border: '1px solid var(--color-portal-border)',
                backgroundColor: '#fff',
                fontSize: 12,
                fontWeight: 800,
                color: 'var(--color-portal-text)',
              }}
            >
              Export CSV
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredTx.map((tx) => (
              <div
                key={tx.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 14px',
                  border: '1px solid var(--color-portal-border)',
                  backgroundColor: '#FAFAFA',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-portal-text)' }}>{tx.title}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
                    {tx.meta} &bull; {tx.status}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 800,
                    color: tx.amount >= 0 ? '#059669' : '#1F2330',
                  }}
                >
                  {tx.amount >= 0 ? `+€${tx.amount.toFixed(2)}` : `-€${Math.abs(tx.amount).toFixed(2)}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'giftcard' && (
        <div className="eneba-portal-card" style={{ padding: 24, maxWidth: 560 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>Redeem Eneba Gift Card</h2>
          <p style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
            Enter your Eneba Gift Card voucher code to credit your Top-up Balance.
          </p>
          <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={giftCode}
              onChange={(e) => setGiftCode(e.target.value)}
              placeholder="Enter gift card code"
              style={{ flex: 1, height: 42, padding: '0 12px', border: '1px solid var(--color-portal-border)', fontWeight: 700 }}
            />
            <button
              type="button"
              onClick={() => setGiftResult(redeemGiftCard(giftCode))}
              className="eneba-btn-primary"
              style={{ width: 'auto', padding: '0 20px' }}
            >
              Redeem
            </button>
          </div>
          {giftResult && (
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                backgroundColor: giftResult.ok ? '#ECFDF5' : '#FEF2F2',
                border: `1px solid ${giftResult.ok ? '#A7F3D0' : '#FECACA'}`,
                color: giftResult.ok ? '#065F46' : '#B91C1C',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {giftResult.message}
            </div>
          )}
        </div>
      )}
      </MaintenanceZone>
    </PortalLayout>
  );
}

export function OrdersKeysPage() {
  const { user, orders, claimAllPendingCashback, showToast, signInWithGoogle } = useApp();
  const [query, setQuery] = useState('');

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.items.some((item) => item.title.toLowerCase().includes(q) || item.digitalKey.toLowerCase().includes(q)),
    );
  }, [orders, query]);

  if (!user.signedIn) {
    return (
      <PortalLayout breadcrumb="Orders & Keys">
        <div className="eneba-portal-card" style={{ padding: 36, textAlign: 'center', maxWidth: 620 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-portal-text)' }}>Sign in to inspect your Keys Library</h1>
          <button type="button" onClick={signInWithGoogle} className="eneba-btn-primary" style={{ marginTop: 18, width: 'auto', padding: '0 24px' }}>
            Continue with Google
          </button>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout breadcrumb="Orders & Keys">
      <div className="eneba-portal-card" style={{ padding: 20, marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-portal-text)' }}>Orders &amp; Keys Library</h1>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>{orders.length} completed orders stored in your account</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--color-portal-border)', padding: '0 10px', height: 38, width: 280, maxWidth: '100%', backgroundColor: '#fff' }}>
          <SearchIcon size={16} color="#6B7280" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order # or product..."
            style={{ border: 'none', outline: 'none', flex: 1, marginLeft: 8, fontSize: 13 }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {filteredOrders.map((order) => (
          <div key={order.id} className="eneba-portal-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-portal-border)', paddingBottom: 12, marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-portal-text)' }}>Order {order.orderNumber}</span>
                <span style={{ marginLeft: 12, fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
                  {order.createdAt} &bull; {order.paymentMethod}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ backgroundColor: '#D1FAE5', color: '#065F46', fontSize: 11, fontWeight: 800, padding: '4px 10px' }}>
                  {order.status}
                </span>
                <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-portal-text)' }}>&euro;{order.totalPaid.toFixed(2)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {order.items.map((item, idx) => (
                <div
                  key={`${order.id}-${idx}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                    padding: 14,
                    backgroundColor: '#F9FAFB',
                    border: '1px solid var(--color-portal-border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img src={item.coverUrl} alt={item.title} style={{ width: 46, height: 60, objectFit: 'cover' }} />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>
                        {item.title} {item.quantity > 1 ? `×${item.quantity}` : ''}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
                        {item.platform} &bull; {item.region} &bull; &euro;{item.unitPrice.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: '#fff', border: '1px dashed #4618AC', padding: '6px 10px' }}>
                      <KeyIcon size={15} color="#4618AC" />
                      <code style={{ fontSize: 12, fontWeight: 800, color: '#4618AC' }}>{item.digitalKey}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(item.digitalKey);
                        showToast(`Key ${item.digitalKey} copied`);
                      }}
                      style={{
                        height: 34,
                        padding: '0 12px',
                        border: 'none',
                        backgroundColor: 'var(--color-yellow)',
                        color: '#000',
                        fontSize: 12,
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <CopyIcon size={13} color="#000" />
                      <span>Copy Key</span>
                    </button>
                    {!item.cashbackClaimed && item.cashbackAmt > 0 && (
                      <button
                        type="button"
                        onClick={claimAllPendingCashback}
                        style={{
                          height: 34,
                          padding: '0 12px',
                          border: 'none',
                          backgroundColor: 'var(--color-cashback)',
                          color: '#000',
                          fontSize: 12,
                          fontWeight: 800,
                        }}
                      >
                        Claim +&euro;{item.cashbackAmt.toFixed(2)} Cashback
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </PortalLayout>
  );
}

export function SettingsPage() {
  const { user, updateUserProfile, toggleLinkedProvider, toggleTwoFactor, toggleNotification, signInWithGoogle } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSettingsTab = (searchParams.get('tab') as 'details' | 'linked' | 'security' | 'notifications') || 'details';
  const [tab, setTab] = useState<'details' | 'linked' | 'security' | 'notifications'>(initialSettingsTab);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab === 'details' || qTab === 'linked' || qTab === 'security' || qTab === 'notifications') {
      setTab(qTab);
    }
  }, [searchParams]);

  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username);
  const [country, setCountry] = useState(user.country);
  const [currency, setCurrency] = useState(user.currency);
  const [language, setLanguage] = useState(user.language);
  const [vatCode, setVatCode] = useState(user.vatCode);
  const [companyCode, setCompanyCode] = useState(user.companyCode);

  if (!user.signedIn) {
    return (
      <PortalLayout breadcrumb="Settings & 2FA">
        <div className="eneba-portal-card" style={{ padding: 36, textAlign: 'center', maxWidth: 620 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-portal-text)' }}>Sign in to edit account settings</h1>
          <button type="button" onClick={signInWithGoogle} className="eneba-btn-primary" style={{ marginTop: 18, width: 'auto', padding: '0 24px' }}>
            Continue with Google
          </button>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout breadcrumb="Settings">
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { id: 'details', label: 'My Details' },
          { id: 'linked', label: 'Linked Accounts' },
          { id: 'security', label: 'Security & 2FA' },
          { id: 'notifications', label: 'Notifications' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              const nextTab = item.id as typeof tab;
              setTab(nextTab);
              setSearchParams({ tab: nextTab });
            }}
            style={{
              height: 38,
              padding: '0 16px',
              border: '1px solid var(--color-portal-border)',
              backgroundColor: tab === item.id ? '#4618AC' : '#fff',
              color: tab === item.id ? '#fff' : 'var(--color-portal-text)',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'details' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateUserProfile({ fullName, username, country, currency, language, vatCode, companyCode });
          }}
          className="eneba-portal-card"
          style={{ padding: 24, maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>My Account Details</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Full Name
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Display Username
              <input value={username} onChange={(e) => setUsername(e.target.value)} style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Region / Country
              <select value={country} onChange={(e) => setCountry(e.target.value)} style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }}>
                <option value="Lithuania">Lithuania</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Preferred Currency
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }}>
                <option value="EUR">EUR (&euro;)</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Interface Language
              <select value={language} onChange={(e) => setLanguage(e.target.value)} style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }}>
                <option value="English">English</option>
                <option value="Lithuanian">Lithuanian</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              VAT Registration Code (optional)
              <input value={vatCode} onChange={(e) => setVatCode(e.target.value)} placeholder="LT100000000000" style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700 }}>
              Company Registration Code (optional)
              <input value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} placeholder="300000000" style={{ height: 40, padding: '0 10px', border: '1px solid var(--color-portal-border)' }} />
            </label>
          </div>
          <div style={{ marginTop: 6 }}>
            <button type="submit" className="eneba-btn-primary" style={{ width: 'auto', padding: '0 24px' }}>
              Save details
            </button>
          </div>
        </form>
      )}

      {tab === 'linked' && (
        <div className="eneba-portal-card" style={{ padding: 24, maxWidth: 680 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)', marginBottom: 14 }}>Linked Social &amp; Gaming Accounts</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {Object.entries(user.linkedProviders).map(([provider, connected]) => (
              <div
                key={provider}
                style={{
                  padding: 14,
                  border: '1px solid var(--color-portal-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>{provider}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: connected ? '#059669' : 'var(--color-portal-muted)' }}>
                    {connected ? 'Connected' : 'Not linked'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLinkedProvider(provider)}
                  style={{
                    height: 32,
                    padding: '0 12px',
                    border: connected ? '1px solid #DC2626' : 'none',
                    backgroundColor: connected ? '#fff' : '#4618AC',
                    color: connected ? '#DC2626' : '#fff',
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                >
                  {connected ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="eneba-portal-card" style={{ padding: 24, maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <LockIcon size={24} color="#4618AC" />
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-portal-text)' }}>Two-Factor Authentication (2FA)</h2>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
                  Protect Wallet transfers and digital key reveals with TOTP verification.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTwoFactor}
              style={{
                height: 36,
                padding: '0 16px',
                border: 'none',
                backgroundColor: user.twoFactorEnabled ? '#059669' : '#E5E7EB',
                color: user.twoFactorEnabled ? '#fff' : '#1F2330',
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              {user.twoFactorEnabled ? '2FA Enabled' : 'Enable 2FA'}
            </button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="eneba-portal-card" style={{ padding: 24, maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)' }}>Email &amp; Alert Preferences</h2>
          {[
            { key: 'wishlistDrops' as const, label: 'Wishlist Price Drop Alerts', desc: 'Get notified immediately when any saved product goes on sale.' },
            { key: 'cashbackExpiry' as const, label: 'Cashback & Bonus Reminders', desc: 'Receive warnings 7 days before unclaimed cashback expires.' },
            { key: 'dealsNewsletter' as const, label: 'Weekly Featured Deals Newsletter', desc: 'Curated Steam, PSN, and Xbox weekend promotions.' },
          ].map((pref) => {
            const active = user.notifications[pref.key];
            return (
              <label
                key={pref.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 14,
                  border: '1px solid var(--color-portal-border)',
                  cursor: 'pointer',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>{pref.label}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' }}>{pref.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleNotification(pref.key)}
                  style={{ width: 18, height: 18, accentColor: '#4618AC' }}
                />
              </label>
            );
          })}
        </div>
      )}
    </PortalLayout>
  );
}
