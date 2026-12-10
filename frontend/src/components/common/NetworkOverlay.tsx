import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { WifiOffIcon } from '../icons/EnebaIcons';

export function GlobalFeedbackOverlay() {
  const navigate = useNavigate();
  const { toastMessage, slowNetwork, simulateNetworkError, setSimulateNetworkError } = useApp();

  return (
    <>
      {/* Live Toast Feedback */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: 68,
            left: 20,
            zIndex: 9000,
            backgroundColor: '#150734',
            border: '1px solid var(--color-cashback)',
            boxShadow: 'var(--shadow-dropdown)',
            padding: '12px 18px',
            color: '#fff',
            fontSize: 13,
            fontWeight: 800,
            maxWidth: 360,
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* Optional Network Error Simulator Overlay */}
      {simulateNetworkError && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(21, 7, 52, 0.92)',
            zIndex: 8500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div className="eneba-panel" style={{ maxWidth: 500, width: '100%', alignItems: 'center', textAlign: 'center', borderColor: 'var(--color-danger)' }}>
            <div style={{ width: 64, height: 64, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-danger-bright)' }}>
              <WifiOffIcon size={30} />
            </div>
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-danger-bright)' }}>NETWORK HICCUP · ERR_CONNECTION_TIMED_OUT</span>
            <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Something went wrong while loading</h2>
            <span style={{ fontSize: 13, lineHeight: '20px', color: 'var(--color-text-secondary)' }}>
              Your connection hiccuped or Eneba servers took too long to respond. Your cart and wallet balance are safe.
            </span>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
              <button
                type="button"
                className="eneba-btn-primary"
                style={{ width: 170, height: 44 }}
                onClick={() => setSimulateNetworkError(false)}
              >
                Try again
              </button>
              <button
                type="button"
                className="eneba-btn-outline"
                style={{ width: 170, height: 44 }}
                onClick={() => {
                  setSimulateNetworkError(false);
                  navigate('/');
                }}
              >
                Go to Homepage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional Slow Network Loader Bar */}
      {slowNetwork && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            backgroundColor: 'var(--color-bg-card)',
            borderBottom: '2px solid var(--color-cashback)',
            padding: '8px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            zIndex: 8200,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-cashback)' }}>
            Slow connection mode active — loading skeleton &amp; delayed responses enabled
          </span>
          <div className="eneba-spinner-ring" style={{ width: 18, height: 18, borderWidth: 3 }} />
        </div>
      )}
    </>
  );
}
