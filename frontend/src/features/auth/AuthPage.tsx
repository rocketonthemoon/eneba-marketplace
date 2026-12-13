import { useSearchParams } from 'react-router-dom';
import { Link, Navigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { useSession } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { EnebaLogo } from '@/shared/ui/EnebaIcons';
import { PageSkeleton } from '@/shared/ui/PageSkeleton';
import { loginErrorKey, safeReturnPath } from './returnPath';

/**
 * /login: Google sign-in only (US-1.1). `?return_to=` is where to go after
 * sign-in (US-1.4); `?error=` is a code from a failed sign-in.
 */
export function LoginPage() {
  const [params] = useSearchParams();
  const { state, signIn } = useSession();
  const { setLocaleModalOpen } = useApp();
  const { lang, t } = useI18n();
  const returnTo = safeReturnPath(params.get('return_to'));
  const errorKey = loginErrorKey(params.get('error'));

  if (state.status === 'loading') return <PageSkeleton />;
  if (state.status === 'signedIn') return <Navigate to={returnTo} replace />;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg-card)', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 'clamp(16px, 4vw, 24px) clamp(14px, 4vw, 32px)' }}>
      <a href="#main-content" className="eneba-skip-link">{t('common.skipToContent')}</a>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <Link to="/" aria-label={t('header.home')} style={{ textDecoration: 'none' }}><EnebaLogo width={132} height={41} /></Link>
        <button
          type="button"
          onClick={() => setLocaleModalOpen(true)}
          style={{ background: 'transparent', border: 'none', color: 'var(--color-text-secondary)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, minHeight: 36 }}
        >
          <img src="/assets/0d979506.svg" alt="" aria-hidden="true" style={{ width: 16, height: 12, borderRadius: 2 }} />
          <span>{t('footer.locale', { language: t(lang === 'lt' ? 'language.lt' : 'language.en') })}</span>
        </button>
      </header>

      <main id="main-content" tabIndex={-1} style={{ maxWidth: 1080, width: '100%', margin: '32px auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 40, flexWrap: 'wrap' }}>
        <div style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: 'clamp(32px, 6vw, 48px)', fontWeight: 800, lineHeight: 1.12, margin: 0 }}>
            {t('login.hi')}<br />{t('login.nice')}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginTop: 14 }}>
            {t('login.intro')}
          </p>
        </div>

        <div style={{ width: 380, maxWidth: '100%', backgroundColor: 'var(--color-bg-primary)', padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{t('login.title')}</h2>
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            {t('login.newHere')}
          </span>

          {errorKey && (
            <div role="alert" style={{ border: '1px solid var(--color-danger)', backgroundColor: 'rgba(231, 106, 140, 0.14)', padding: '10px 12px', fontSize: 13, fontWeight: 700 }}>
              {t(errorKey)}
            </div>
          )}

          <button
            type="button"
            onClick={() => signIn(returnTo)}
            style={{ width: '100%', height: 44, backgroundColor: '#fff', color: '#000', border: 'none', fontSize: 14, fontWeight: 800 }}
          >
            {t('login.google')}
          </button>
        </div>
      </main>

      <footer style={{ display: 'flex', justifyContent: 'center', gap: 20, fontSize: 12, color: 'var(--color-text-secondary)', flexWrap: 'wrap' }}>
        <span>{t('login.terms')}</span>
        <span>{t('login.privacy')}</span>
        <span>{t('checkout.copyright', { year: new Date().getFullYear() })}</span>
      </footer>
    </div>
  );
}
