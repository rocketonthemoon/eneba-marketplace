import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../shared/state/AppContext';
import { CheckoutLayout } from '../../shared/layout/CheckoutLayout';

export function CartPage() {
  const navigate = useNavigate();
  const { cart, promoCode, promoDiscountPct, updateCartQty, removeFromCart, applyPromoCode } = useApp();
  const [promoInput, setPromoInput] = useState(promoCode);

  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const discountAmt = Number(((subtotal * promoDiscountPct) / 100).toFixed(2));
  const finalSubtotal = Number((subtotal - discountAmt).toFixed(2));
  const cashbackTotal = cart.reduce((s, i) => s + i.cashbackAmt * i.quantity, 0);

  return (
    <CheckoutLayout step={1}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Your shopping cart ({cart.reduce((s, i) => s + i.quantity, 0)})</h1>

        {cart.length === 0 ? (
          <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 40 }}>
            <span style={{ fontSize: 18, fontWeight: 800 }}>Your shopping cart is empty</span>
            <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Browse deals and add digital keys to continue.</span>
            <Link to="/store" className="eneba-btn-primary" style={{ width: 200, height: 44 }}>Browse Store</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.offerId}`}
                  style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-border-subtle)', padding: 16, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}
                >
                  <img src={item.coverUrl} alt={item.title} style={{ width: 64, height: 88, objectFit: 'cover' }} />
                  <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 14, fontWeight: 800 }}>{item.title}</span>
                    <span style={{ fontSize: 12, color: 'var(--color-teal)', fontWeight: 800 }}>{item.region} · {item.platform} · {item.sellerName}</span>
                    <span style={{ fontSize: 12, color: 'var(--color-lime)', fontWeight: 800 }}>+€{(item.cashbackAmt * item.quantity).toFixed(2)} Cashback</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={() => updateCartQty(item.productId, item.offerId, -1)} style={{ width: 32, height: 32, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontWeight: 800 }}>-</button>
                    <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 800 }}>{item.quantity}</span>
                    <button type="button" onClick={() => updateCartQty(item.productId, item.offerId, 1)} style={{ width: 32, height: 32, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', color: '#fff', fontWeight: 800 }}>+</button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <span style={{ fontSize: 18, fontWeight: 800 }}>€{(item.unitPrice * item.quantity).toFixed(2)}</span>
                    <button type="button" onClick={() => removeFromCart(item.productId, item.offerId)} style={{ background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 12, fontWeight: 800 }}>Remove</button>
                  </div>
                </div>
              ))}

              {/* Promo Box */}
              <div className="eneba-panel" style={{ padding: 18 }}>
                <span style={{ fontSize: 14, fontWeight: 800 }}>Promo code</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Enter promo code"
                    style={{ flex: 1, height: 42, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 12px', color: '#fff', fontSize: 13 }}
                  />
                  <button
                    type="button"
                    className="eneba-btn-outline"
                    style={{ width: 110, height: 42 }}
                    onClick={() => applyPromoCode(promoInput)}
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            {/* Order Summary */}
            <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, backgroundColor: 'var(--color-bg-tile)', padding: 22, boxShadow: 'var(--shadow-tile)', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Order summary</h2>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>Items subtotal</span><span>€{subtotal.toFixed(2)}</span>
              </div>
              {discountAmt > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-lime)', fontWeight: 800 }}>
                  <span>Promo ({promoCode})</span><span>-€{discountAmt.toFixed(2)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-cashback)', fontWeight: 800 }}>
                <span>Cashback reward</span><span>+€{cashbackTotal.toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>Total</span>
                <span style={{ fontSize: 24, fontWeight: 800 }}>€{finalSubtotal.toFixed(2)}</span>
              </div>
              <button type="button" className="eneba-btn-primary" style={{ height: 44 }} onClick={() => navigate('/checkout')}>
                Proceed to checkout
              </button>
            </aside>
          </div>
        )}
      </div>
    </CheckoutLayout>
  );
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const { cart, promoDiscountPct, topupBalance, cashbackBalance, placeOrderStripeTest } = useApp();

  const [paymentMethod, setPaymentMethod] = useState<'stripe' | 'paypal' | 'apple'>('stripe');
  const [useWallet, setUseWallet] = useState(false);
  const [useCashback, setUseCashback] = useState(false);
  const [processing, setProcessing] = useState(false);

  const rawSubtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const afterPromo = rawSubtotal * (1 - promoDiscountPct / 100);
  const cashbackApplied = useCashback && cashbackBalance >= 5 ? Number(Math.min(10, afterPromo * 0.3, cashbackBalance).toFixed(2)) : 0;
  const remaining = Math.max(0, afterPromo - cashbackApplied);
  const walletApplied = useWallet ? Number(Math.min(topupBalance, remaining).toFixed(2)) : 0;
  const dueNow = Number(Math.max(0, remaining - walletApplied).toFixed(2));

  const handleConfirm = () => {
    if (cart.length === 0) return;
    setProcessing(true);
    const created = placeOrderStripeTest({
      useWallet,
      useCashback,
      paymentMethodLabel:
        paymentMethod === 'stripe'
          ? 'Stripe Card'
          : paymentMethod === 'paypal'
            ? 'PayPal Express'
            : 'Apple Pay',
    });
    setProcessing(false);
    if (created) {
      navigate('/key-reveal');
    }
  };

  return (
    <CheckoutLayout step={2}>
      <div className="eneba-container" style={{ paddingTop: 28, paddingBottom: 48, gap: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Checkout &amp; Payment</h1>

        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 300, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Combined Payment Wallet/Cashback Toggle */}
            <div className="eneba-panel" style={{ gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Combined Payment — Eneba Wallet &amp; Cashback</span>
              <button
                type="button"
                onClick={() => setUseWallet(!useWallet)}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: 'var(--color-bg-section-alt)', border: useWallet ? '1px solid var(--color-yellow)' : '1px solid var(--color-border-subtle)', color: '#fff' }}
              >
                <span>Use Eneba Top-up Balance (Available: €{topupBalance.toFixed(2)})</span>
                <strong style={{ color: useWallet ? 'var(--color-yellow)' : 'var(--color-text-muted)' }}>{useWallet ? `ON (-€${walletApplied.toFixed(2)})` : 'OFF'}</strong>
              </button>
              <button
                type="button"
                disabled={cashbackBalance < 5}
                onClick={() => setUseCashback(!useCashback)}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: 'var(--color-bg-section-alt)', border: useCashback ? '1px solid var(--color-cashback)' : '1px solid var(--color-border-subtle)', color: '#fff', opacity: cashbackBalance < 5 ? 0.6 : 1 }}
              >
                <span>Use Claimed Cashback (€{cashbackBalance.toFixed(2)} · 30% / €10 max, €5 min)</span>
                <strong style={{ color: useCashback ? 'var(--color-cashback)' : 'var(--color-text-muted)' }}>
                  {cashbackBalance < 5 ? 'Need €5 min' : useCashback ? `ON (-€${cashbackApplied.toFixed(2)})` : 'OFF'}
                </strong>
              </button>
            </div>

            {/* Payment Method */}
            <div className={`eneba-payment-option ${paymentMethod === 'stripe' ? 'eneba-payment-option--selected' : ''}`} onClick={() => setPaymentMethod('stripe')} style={{ cursor: 'pointer', flexDirection: 'column', alignItems: 'stretch' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 15, fontWeight: 800 }}>Credit / Debit Card (Stripe)</span>
                <span style={{ fontSize: 12, color: 'var(--color-cashback)', fontWeight: 800 }}>Stripe Elements</span>
              </div>
              {paymentMethod === 'stripe' && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
                  <div className="eneba-input" style={{ flex: 2, minWidth: 180, color: 'var(--color-text-muted)' }}>Card number (via Stripe Elements)</div>
                  <div className="eneba-input" style={{ flex: 1, minWidth: 80, color: 'var(--color-text-muted)' }}>MM / YY</div>
                  <div className="eneba-input" style={{ flex: 1, minWidth: 70, color: 'var(--color-text-muted)' }}>CVC</div>
                </div>
              )}
            </div>

            <div className={`eneba-payment-option ${paymentMethod === 'paypal' ? 'eneba-payment-option--selected' : ''}`} onClick={() => setPaymentMethod('paypal')} style={{ cursor: 'pointer' }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>PayPal</span>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Express checkout</span>
            </div>

            <div className={`eneba-payment-option ${paymentMethod === 'apple' ? 'eneba-payment-option--selected' : ''}`} onClick={() => setPaymentMethod('apple')} style={{ cursor: 'pointer' }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Apple Pay</span>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>1-tap biometric</span>
            </div>
          </div>

          <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, backgroundColor: 'var(--color-bg-tile)', padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Payment Summary</h2>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>Order subtotal</span><span>€{afterPromo.toFixed(2)}</span>
            </div>
            {walletApplied > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-cashback)' }}>
                <span>Eneba Wallet</span><span>-€{walletApplied.toFixed(2)}</span>
              </div>
            )}
            {cashbackApplied > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-lime)' }}>
                <span>Cashback applied</span><span>-€{cashbackApplied.toFixed(2)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 12 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Charge now</span>
              <span style={{ fontSize: 24, fontWeight: 800 }}>€{dueNow.toFixed(2)}</span>
            </div>
            <button
              type="button"
              disabled={processing || cart.length === 0}
              className="eneba-btn-primary"
              style={{ height: 44 }}
              onClick={handleConfirm}
            >
              {processing ? 'Processing payment...' : `Confirm & Pay €${dueNow.toFixed(2)}`}
            </button>
          </aside>
        </div>
      </div>
    </CheckoutLayout>
  );
}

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
