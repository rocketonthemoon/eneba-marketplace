import { Link } from 'react-router-dom';
import { useApp } from '@/shared/state/AppContext';
import { CheckoutLayout } from '@/shared/layout/CheckoutLayout';

// Prototype key page, moved here from checkout/CartCheckoutPages.tsx
// (project-structure.md §4.2). Roadmap PR 18 replaces it with the real
// reveal page.
export function KeyRevealPage() {
  const { latestOrder, showToast } = useApp();

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS previews
    }
    showToast(`Copied activation key: ${key}`);
  };

  return (
    <CheckoutLayout step={3}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        {!latestOrder ? (
          <div className="eneba-panel">
            <span>No recent completed order yet.</span>
            <Link to="/store" className="eneba-btn-primary" style={{ width: 200, height: 42 }}>Browse Store</Link>
          </div>
        ) : (
          <>
            <div style={{ backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-teal)', padding: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-teal-bright)' }}>
                ORDER {latestOrder.orderNumber} CONFIRMED · {latestOrder.paymentMethod}
              </span>
              <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Your digital keys are ready!</h1>
              <span style={{ fontSize: 13, color: 'var(--color-lime)', fontWeight: 800 }}>
                You can claim order cashback inside Orders &amp; Wallet at any time.
              </span>
            </div>

            {latestOrder.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="eneba-panel" style={{ gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <img src={item.coverUrl} alt={item.title} style={{ width: 56, height: 78, objectFit: 'cover' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-teal)', fontWeight: 800 }}>{item.region} · {item.platform}</div>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>€{item.unitPrice.toFixed(2)}</div>
                </div>
                <div style={{ border: '1px dashed var(--color-yellow)', backgroundColor: 'var(--color-bg-section-alt)', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 800, color: 'var(--color-yellow)' }}>
                    {item.digitalKey}
                  </span>
                  <button
                    type="button"
                    className="eneba-btn-primary"
                    style={{ width: 120, height: 40, fontSize: 13 }}
                    onClick={() => copyKey(item.digitalKey)}
                  >
                    Copy key
                  </button>
                </div>
              </div>
            ))}

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/orders" className="eneba-btn-primary" style={{ width: 220, height: 44 }}>Go to Keys Library</Link>
              <Link to="/" className="eneba-btn-outline" style={{ width: 220, height: 44 }}>Back to Marketplace</Link>
            </div>
          </>
        )}
      </div>
    </CheckoutLayout>
  );
}
