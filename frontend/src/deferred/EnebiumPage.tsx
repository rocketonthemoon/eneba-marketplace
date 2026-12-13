import { useState } from 'react';
import { useApp } from '../shared/state/AppContext';
import { StoreHeader } from '../shared/layout/Header';
import { StoreFooterFull } from '../shared/layout/Footer';
import { CartIcon, GemIcon } from '../shared/ui/EnebaIcons';
import { MaintenanceZone } from '../shared/ui/MaintenanceZone';

const FAQS = [
  { q: 'What is Enebium and how does it work?', a: 'Enebium is Eneba’s loyalty gem currency earned automatically on purchases and club achievements.' },
  { q: 'How do I spend Enebium in Raffles & Auctions?', a: 'Enter daily Gift Card Spins or Auctions using at least 10 Enebium to win wallet gift cards and keys.' },
  { q: 'Does Enebium expire?', a: 'Earned Enebium remains active in your account for 12 months of continuous membership.' },
];

export function EnebiumPage() {
  const { enebiumBalance, enebiumJoined, joinEnebiumClub, spinEnebiumReward } = useApp();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [lastPrize, setLastPrize] = useState<number | null>(null);

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <main id="main-content" tabIndex={-1}>
      <MaintenanceZone>

      <section style={{ width: '100%', backgroundColor: '#220a52', padding: '44px 20px' }}>
        <div className="eneba-container" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 28 }}>
          <div style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h1 style={{ fontSize: 'clamp(28px, 5vw, 42px)', fontWeight: 800, margin: 0 }}>Enebium Club</h1>
            <span style={{ fontSize: 20, fontWeight: 600 }}>Collect Enebium and enjoy awesome perks!</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'var(--color-cashback)', fontWeight: 600 }}>
              <span>✓ Collect Enebium on each purchase</span>
              <span>✓ Earn more by completing achievements</span>
              <span>✓ Try your luck in daily events</span>
            </div>
            <div style={{ display: 'flex', gap: 12, paddingTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="eneba-btn-primary" style={{ width: 200, height: 44 }} onClick={joinEnebiumClub}>
                {enebiumJoined ? 'Club Member ✓' : 'Join Enebium Club'}
              </button>
              <button
                type="button"
                className="eneba-btn-teal"
                style={{ height: 44 }}
                onClick={() => {
                  const won = spinEnebiumReward();
                  if (won > 0) setLastPrize(won);
                }}
              >
                Redeem Rewards
              </button>
            </div>
          </div>

          <div className="eneba-panel" style={{ width: 420, maxWidth: '100%', alignItems: 'center', textAlign: 'center', borderColor: 'var(--color-cashback)' }}>
            <div style={{ width: 80, height: 80, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-cashback)' }}>
              <GemIcon size={40} />
            </div>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-text-secondary)' }}>YOUR ENEBIUM BALANCE</span>
            <span style={{ fontSize: 34, fontWeight: 800, color: 'var(--color-cashback)' }}>{enebiumBalance} 💎</span>
            {lastPrize !== null && (
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-lime)' }}>Last spin reward: +{lastPrize} Enebium!</span>
            )}
          </div>
        </div>
      </section>

      <section className="eneba-section">
        <div className="eneba-container" style={{ gap: 28 }}>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <div className="eneba-panel" style={{ flex: 1, minWidth: 240, alignItems: 'center', textAlign: 'center' }}>
              <CartIcon size={28} style={{ color: 'var(--color-cashback)' }} />
              <strong>Collect Enebium</strong>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Every completed order earns loyalty Enebium gems automatically.</span>
            </div>
            <div className="eneba-panel" style={{ flex: 1, minWidth: 240, alignItems: 'center', textAlign: 'center' }}>
              <GemIcon size={28} style={{ color: 'var(--color-yellow)' }} />
              <strong>Complete achievements</strong>
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Reach 20+ buyer milestones and unlock +100 bonus Enebium.</span>
            </div>
          </div>

          <div style={{ maxWidth: 800, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, textAlign: 'center' }}>FAQ</h2>
            {FAQS.map((item, idx) => (
              <div key={item.q} className="eneba-panel" style={{ padding: '14px 20px', gap: 8 }}>
                <button
                  type="button"
                  aria-expanded={openFaq === idx}
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 14, fontWeight: 800, display: 'flex', justifyContent: 'space-between', width: '100%', textAlign: 'left', padding: '4px 0', minHeight: 32 }}
                >
                  <span>{item.q}</span>
                  <span>{openFaq === idx ? '▲' : '▼'}</span>
                </button>
                {openFaq === idx && (
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '19px' }}>{item.a}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      </MaintenanceZone>
      </main>

      <StoreFooterFull />
    </div>
  );
}
