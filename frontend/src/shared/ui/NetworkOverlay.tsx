import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { useApp } from '../state/AppContext';
import { WifiOffIcon } from './EnebaIcons';
import { StatusModal } from './StatusModal';

export function GlobalFeedbackOverlay() {
  const navigate = useNavigate();
  const { t } = useI18n();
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
        <StatusModal
          icon={<WifiOffIcon size={30} />}
          tag={t('network.tag')}
          title={t('network.title')}
          message={t('network.message')}
          actions={[
            { label: t('common.tryAgain'), onClick: () => setSimulateNetworkError(false) },
            {
              label: t('common.goHome'),
              variant: 'outline',
              onClick: () => {
                setSimulateNetworkError(false);
                navigate('/');
              },
            },
          ]}
        />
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
