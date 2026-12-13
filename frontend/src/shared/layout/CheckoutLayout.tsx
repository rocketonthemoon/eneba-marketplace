import React from 'react';
import { Link } from '@/shared/i18n/router';
import { useApp } from '../state/AppContext';
import { useI18n } from '../i18n/i18n';
import { EnebaLogo, EnebaMark } from '../ui/EnebaIcons';

export function CheckoutLayout({ step, children }: { step: 1 | 2 | 3; children: React.ReactNode }) {
  const { setLocaleModalOpen } = useApp();
  const { lang, t } = useI18n();
  const steps = [
    { num: 1, label: t('checkout.step.cart') },
    { num: 2, label: t('checkout.step.payment') },
    { num: 3, label: t('checkout.step.product') },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg-primary)', color: '#fff' }}>
      <a href="#main-content" className="eneba-skip-link">{t('common.skipToContent')}</a>
      <header style={{ width: '100%', backgroundColor: 'var(--color-bg-section-alt)', borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div
          className="eneba-container"
          style={{ height: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}
        >
          <Link to="/" aria-label={t('header.home')} style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="eneba-mobile-only" style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-teal-bright)' }}>
              {t('checkout.stepOf', { step })}
            </span>

            <button
              type="button"
              onClick={() => setLocaleModalOpen(true)}
              aria-label={t('header.locale')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, background: 'transparent', border: 'none', color: '#fff', minHeight: 36 }}
            >
              <img src="/assets/0d979506.svg" alt="" aria-hidden="true" style={{ width: 16, height: 12, borderRadius: 999 }} />
              <span className="eneba-desktop-only">{t('header.localeShort', { language: t(lang === 'lt' ? 'language.lt' : 'language.en') })}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} style={{ flex: 1, width: '100%' }}>{children}</main>

      <footer className="eneba-footer" style={{ padding: '24px 20px', textAlign: 'center', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>{t('checkout.riskFree')}</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{t('checkout.copyright', { year: new Date().getFullYear() })}</span>
      </footer>
    </div>
  );
}
