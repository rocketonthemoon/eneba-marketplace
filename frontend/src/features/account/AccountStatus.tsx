// The loading and error cards both account pages show while GET /api/account is not ready.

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
  return (
    <div className="eneba-portal-card" style={{ padding: 20, maxWidth: 680 }} aria-busy="true">
      <span style={portalMuted}>Loading your account…</span>
    </div>
  );
}

export function AccountError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      className="eneba-portal-card"
      role="alert"
      style={{ padding: 20, maxWidth: 680, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <span style={{ fontSize: 14, color: 'var(--color-portal-text)' }}>We couldn't load your account.</span>
      <button type="button" style={outlineButton} onClick={onRetry}>Try again</button>
    </div>
  );
}
