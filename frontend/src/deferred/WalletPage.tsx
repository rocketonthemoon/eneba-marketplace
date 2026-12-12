// The signed-in Wallet view: out of the MVP, kept view-only (project-structure.md §4).
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../shared/session/session';
import { useApp } from '../shared/state/AppContext';
import { PageSkeleton } from '../shared/ui/PageSkeleton';
import { PortalLayout } from '../shared/layout/PortalLayout';
import { MaintenanceZone } from '../shared/ui/MaintenanceZone';
import { WalletIcon } from '../shared/ui/EnebaIcons';

const WALLET_TABS = ['overview', 'cashback', 'transactions', 'giftcard'] as const;

/** The `?tab=` value when it names a known tab, else the first tab. */
function tabFrom<T extends string>(params: URLSearchParams, tabs: readonly T[]): T {
  const raw = params.get('tab');
  return tabs.find((t) => t === raw) ?? tabs[0];
}

export function WalletPage() {
  const {
    topupBalance,
    bonusBalance,
    cashbackBalance,
    pendingCashback,
    transactions,
    topUpWallet,
    transferBonusToWallet,
    claimAllPendingCashback,
    redeemGiftCard,
    showToast,
  } = useApp();
  const { state: auth, signIn } = useSession();

  const [searchParams, setSearchParams] = useSearchParams();
  // The tab lives in the URL only, so back/forward and shared links work.
  const tab = tabFrom(searchParams, WALLET_TABS);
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

  if (auth.status === 'loading') return <PageSkeleton />;
  if (auth.status === 'signedOut') {
    return (
      <PortalLayout breadcrumb="Balance">
        <div className="eneba-portal-card" style={{ padding: 36, textAlign: 'center', maxWidth: 620 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-portal-text)' }}>Sign in to open your Eneba Wallet</h1>
          <p style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: 'var(--color-portal-muted)' }}>
            View top-up funds, bonus credits, cashback rewards, and gift card redemptions.
          </p>
          <button type="button" onClick={() => signIn()} className="eneba-btn-primary" style={{ marginTop: 20, width: 'auto', padding: '0 24px' }}>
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
