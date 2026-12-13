import { Link } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';

/** Dedicated 404 fallback page for unmatched routes. */
export function NotFoundPage() {
  const { t } = useI18n();

  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />

      <main id="main-content" tabIndex={-1} className="eneba-section" style={{ paddingTop: 56, paddingBottom: 72, flex: 1 }}>
        <div className="eneba-container">
          <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 40, gap: 14 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-yellow)', letterSpacing: 1 }}>404</span>
            <h1 style={{ fontSize: 'clamp(22px, 4vw, 28px)', fontWeight: 800, margin: 0 }}>{t('notFound.title')}</h1>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-secondary)', maxWidth: 440 }}>
              {t('notFound.hint')}
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', paddingTop: 6 }}>
              <Link to="/" className="eneba-btn-primary" style={{ width: 'auto', minWidth: 170, height: 42, padding: '0 20px' }}>
                {t('notFound.goHome')}
              </Link>
              <Link to="/store" className="eneba-btn-outline" style={{ width: 'auto', minWidth: 170, height: 42, padding: '0 20px' }}>
                {t('product.backToStore')}
              </Link>
            </div>
          </div>
        </div>
      </main>

      <StoreFooterFull />
    </div>
  );
}
