import { useSyncExternalStore } from 'react';
import { getColdStartPhase, retryNow, subscribeColdStart } from '../api/coldStart';

const MESSAGES = {
  retrying: 'Waking up the server — retrying…',
  slow: 'Still waking up the server — retrying…',
  stopped: "We couldn't reach the server.",
} as const;

/** The cold-start banner of api-conventions.md §7, shown above every page. */
export function ColdStartBanner() {
  const phase = useSyncExternalStore(subscribeColdStart, getColdStartPhase);
  if (phase === 'idle') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 8300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: '8px 20px',
        backgroundColor: 'var(--color-bg-card)',
        borderBottom: '2px solid var(--color-cashback)',
        color: '#fff',
        fontSize: 13,
        fontWeight: 800,
      }}
    >
      {phase !== 'stopped' && <div className="eneba-spinner-ring" style={{ width: 16, height: 16, borderWidth: 3 }} />}
      <span>{MESSAGES[phase]}</span>
      {phase !== 'retrying' && (
        <button type="button" className="eneba-btn-primary" style={{ width: 'auto', height: 30, padding: '0 14px', fontSize: 12 }} onClick={retryNow}>
          Retry Connection
        </button>
      )}
    </div>
  );
}
