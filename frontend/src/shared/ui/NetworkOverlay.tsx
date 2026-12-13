import { useApp } from '../state/AppContext';

export function GlobalFeedbackOverlay() {
  const { toastMessage } = useApp();

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: 'fixed',
        bottom: 68,
        left: 20,
        right: 20,
        zIndex: 9000,
        backgroundColor: '#150734',
        border: '1px solid var(--color-cashback)',
        boxShadow: 'var(--shadow-dropdown)',
        padding: '12px 18px',
        color: '#fff',
        fontSize: 13,
        fontWeight: 800,
        maxWidth: 'min(360px, calc(100vw - 40px))',
      }}
    >
      {toastMessage}
    </div>
  );
}
