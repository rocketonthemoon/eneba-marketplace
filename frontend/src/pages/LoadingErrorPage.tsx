import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { StoreHeader } from '../components/layout/Header';
import { StoreFooterFull } from '../components/layout/Footer';
import { AlertCircleIcon, CheckCircleIcon, WifiOffIcon } from '../components/icons/EnebaIcons';

export function LoadingErrorPage() {
  const { slowNetwork, setSlowNetwork, simulateNetworkError, setSimulateNetworkError, showToast } = useApp();
  const [previewMode, setPreviewMode] = useState<'skeleton' | 'timeout' | 'inline'>('skeleton');
  const [retrying, setRetrying] = useState(false);

  const handleRetryTest = () => {
    setRetrying(true);
    setTimeout(() => {
      setRetrying(false);
      setSimulateNetworkError(false);
      showToast('Reconnected cleanly to Eneba Marketplace edge API');
    }, 900);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-bg-deep)' }}>
      <StoreHeader />

      <main className="eneba-container" style={{ paddingTop: 28, paddingBottom: 60, flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: '#fff' }}>Loading &amp; Network Error States</h1>
            <p style={{ marginTop: 4, fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)' }}>
              Test global network hiccup overlays, skeleton card loaders, and payment/key error recovery banners.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSlowNetwork(!slowNetwork)}
              style={{
                height: 38,
                padding: '0 14px',
                border: '1px solid var(--color-yellow)',
                backgroundColor: slowNetwork ? 'var(--color-yellow)' : 'var(--color-bg-card)',
                color: slowNetwork ? '#000' : '#fff',
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              Global Slow Network: {slowNetwork ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setSimulateNetworkError(!simulateNetworkError)}
              style={{
                height: 38,
                padding: '0 14px',
                border: '1px solid var(--color-danger)',
                backgroundColor: simulateNetworkError ? 'var(--color-danger)' : 'var(--color-bg-card)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              Global Network Error Modal: {simulateNetworkError ? 'ACTIVE' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Mode tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 22, flexWrap: 'wrap' }}>
          {[
            { id: 'skeleton', label: '1. Skeleton Storefront Loader' },
            { id: 'timeout', label: '2. Network Hiccup / Timeout' },
            { id: 'inline', label: '3. Contextual Payment & Key Errors' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPreviewMode(tab.id as typeof previewMode)}
              style={{
                height: 40,
                padding: '0 16px',
                border: '1px solid var(--color-border)',
                backgroundColor: previewMode === tab.id ? '#fff' : 'var(--color-bg-card)',
                color: previewMode === tab.id ? '#000' : '#fff',
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {previewMode === 'skeleton' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Top-right Header + Settings Save Button Spinners */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
              <div style={{ flex: 1, minWidth: 280, backgroundColor: '#4618AC', padding: 20, border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, fontWeight: 800 }}>Header Auth / Session Loading</span>
                <div className="eneba-spinner" />
              </div>

              <div style={{ flex: 1, minWidth: 280, backgroundColor: '#4618AC', padding: 20, border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                <span style={{ fontSize: 13, fontWeight: 800 }}>Modal Save Action Loading</span>
                <button
                  type="button"
                  disabled
                  className="eneba-btn-primary"
                  style={{ width: 140, height: 40, fontSize: 14, gap: 8, backgroundColor: '#c7a742', cursor: 'default' }}
                >
                  <span className="eneba-spinner eneba-spinner--sm eneba-spinner--dark" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            {/* Shimmering Section Heading Bar + Dark Indigo Cards with Centered White Spinners */}
            <div style={{ backgroundColor: 'var(--color-bg-primary)', padding: 24, border: '1px solid var(--color-border)' }}>
              <div style={{ marginBottom: 20 }}>
                <div className="eneba-skeleton-bar" />
              </div>

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4, 5].map((idx) => (
                  <div key={idx} className="eneba-skeleton-card">
                    <div className="eneba-spinner" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {previewMode === 'timeout' && (
          <div style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border)', padding: '44px 24px', textAlign: 'center', maxWidth: 680 }}>
            <div style={{ width: 64, height: 64, margin: '0 auto 16px', backgroundColor: 'rgba(255, 59, 92, 0.14)', borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <WifiOffIcon size={32} color="#FF3B5C" />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: '#fff' }}>Connection interrupted</h2>
            <p style={{ marginTop: 10, fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
              We could not reach the Eneba marketplace inventory server within 10 seconds. Check your internet connection or retry cleanly.
            </p>
            <div style={{ marginTop: 12, display: 'inline-block', padding: '5px 12px', backgroundColor: 'var(--color-bg-deep)', fontSize: 11, fontWeight: 800, color: '#FF9DA9' }}>
              ERR_CONNECTION_TIMED_OUT &bull; Retry attempt #1
            </div>
            <div style={{ marginTop: 22, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button type="button" onClick={handleRetryTest} className="eneba-btn-primary" style={{ width: 'auto', padding: '0 22px' }}>
                {retrying ? 'Reconnecting...' : 'Retry Connection'}
              </button>
              <Link to="/" style={{ height: 42, padding: '0 18px', border: '1px solid var(--color-border)', display: 'inline-flex', alignItems: 'center', color: '#fff', fontSize: 13, fontWeight: 800, textDecoration: 'none' }}>
                Back to Storefront
              </Link>
            </div>
          </div>
        )}

        {previewMode === 'inline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 780 }}>
            <div style={{ backgroundColor: '#2E111B', border: '1px solid #FF3B5C', padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <AlertCircleIcon size={22} color="#FF3B5C" />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Stripe Payment Authorization Failed (card_declined)</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#FCA5A5', marginTop: 2 }}>
                    Your card issuer declined the test charge. Verify CVC or switch to Eneba Wallet.
                  </div>
                </div>
              </div>
              <Link to="/checkout" style={{ padding: '8px 14px', backgroundColor: '#FF3B5C', color: '#fff', fontSize: 12, fontWeight: 800, textDecoration: 'none' }}>
                Try Checkout Again
              </Link>
            </div>

            <div style={{ backgroundColor: '#281F10', border: '1px solid #FAD318', padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <AlertCircleIcon size={22} color="#FAD318" />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Digital Key Vault Temporary 503 Timeout</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#FDE68A', marginTop: 2 }}>
                    Supplier key decryption took longer than expected. Your payment was captured safely and your key is queued.
                  </div>
                </div>
              </div>
              <button type="button" onClick={handleRetryTest} style={{ padding: '8px 14px', border: 'none', backgroundColor: '#FAD318', color: '#000', fontSize: 12, fontWeight: 800 }}>
                Poll Key Status
              </button>
            </div>

            <div style={{ backgroundColor: '#0D2A24', border: '1px solid #23C299', padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
              <CheckCircleIcon size={22} color="#23C299" />
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Idempotency &amp; Wallet Double-Spend Guard Active</div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#A7F3D0', marginTop: 2 }}>
                  Retrying checkout after a network hiccup never double-charges your Eneba Wallet or Stripe card.
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <StoreFooterFull />
    </div>
  );
}
