import { useI18n } from '../i18n/i18n';

/** Shown while a page's code or the signed-in user is still loading. */
export function PageSkeleton() {
  const { t } = useI18n();
  return (
    <div
      aria-busy="true"
      aria-label={t('common.loading')}
      style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg-primary)', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}
    >
      <div className="eneba-skeleton-bar" style={{ width: 160, height: 32 }} />
      <div className="eneba-skeleton-bar" style={{ width: '100%', maxWidth: 1080, height: 44 }} />
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="eneba-skeleton-card" />
        ))}
      </div>
    </div>
  );
}
