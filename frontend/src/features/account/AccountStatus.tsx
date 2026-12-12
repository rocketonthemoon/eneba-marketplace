// The loading and error cards both account pages show while GET /api/account is not ready.

import { useI18n } from '@/shared/i18n/i18n';

export const portalMuted = { fontSize: 12, fontWeight: 600, color: 'var(--color-portal-muted)' } as const;

export const outlineButton = {
  height: 34,
  padding: '0 14px',
  fontSize: 13,
  fontWeight: 800,
  border: '1px solid var(--color-portal-border)',
  backgroundColor: '#fff',
  color: 'var(--color-portal-text)',
  cursor: 'pointer',
} as const;

export function AccountLoading() {
  const { t } = useI18n();
  return (
    <div className="eneba-portal-card" style={{ padding: 20, maxWidth: 680 }} aria-busy="true">
      <span style={portalMuted}>{t('account.loading')}</span>
    </div>
  );
}

export function AccountError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div
      className="eneba-portal-card"
      role="alert"
      style={{ padding: 20, maxWidth: 680, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <span style={{ fontSize: 14, color: 'var(--color-portal-text)' }}>{t('account.loadFailed')}</span>
      <button type="button" style={outlineButton} onClick={onRetry}>{t('common.tryAgain')}</button>
    </div>
  );
}
