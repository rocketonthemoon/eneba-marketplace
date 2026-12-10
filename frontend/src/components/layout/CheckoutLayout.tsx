import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { EnebaLogo, EnebaMark } from '../icons/EnebaIcons';

export function CheckoutLayout({ step, children }: { step: 1 | 2 | 3; children: React.ReactNode }) {
  const { user, setLocaleModalOpen } = useApp();
  const steps = [
    { num: 1, label: 'Cart' },
    { num: 2, label: 'Payment' },
    { num: 3, label: 'Get your product' },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg-primary)', color: '#fff' }}>
      <header style={{ width: '100%', backgroundColor: 'var(--color-bg-section-alt)', borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div
          className="eneba-container"
          style={{ height: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}
        >
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <span className="eneba-desktop-only"><EnebaLogo width={118} height={36} /></span>
            <span className="eneba-mobile-only" style={{ alignItems: 'center', gap: 8 }}>
              <EnebaMark size={28} />
              <span style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{steps[step - 1].label}</span>
            </span>
          </Link>

          <div className="eneba-desktop-only" style={{ alignItems: 'center', gap: 14 }}>
            {steps.map((s, idx) => {
              const active = step >= s.num;
              return (
                <div key={s.num} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className={`eneba-checkout-step ${active ? 'eneba-checkout-step--active' : ''}`}>{s.num}</div>
                  <span style={{ fontSize: 13, fontWeight: 800, color: active ? '#fff' : 'var(--color-text-muted)' }}>
                    {s.label}
                  </span>
                  {idx < 2 && <div style={{ width: 28, height: 1, backgroundColor: 'var(--color-border-subtle)' }} />}
                </div>
              );
            })}
          </div>

          <span className="eneba-mobile-only" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-teal-bright)' }}>
            Step {step} of 3
          </span>

          <button
            type="button"
            onClick={() => setLocaleModalOpen(true)}
            className="eneba-desktop-only"
            style={{ alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, background: 'transparent', border: 'none', color: '#fff' }}
          >
            <img src="/assets/0d979506.svg" alt="LT" style={{ width: 16, height: 12, borderRadius: 999 }} />
            <span>{user.language} | {user.currency}</span>
          </button>
        </div>
      </header>

      <main style={{ flex: 1, width: '100%' }}>{children}</main>

      <footer className="eneba-footer" style={{ padding: '24px 20px', textAlign: 'center', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Shopping on Eneba is risk-free &amp; easy!</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Copyright © 2026 Eneba. All Rights Reserved.</span>
      </footer>
    </div>
  );
}
