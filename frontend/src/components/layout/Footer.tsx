import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { EnebaMark } from '../icons/EnebaIcons';

export function StoreFooterFull() {
  const { user, setLocaleModalOpen } = useApp();

  return (
    <footer style={{ width: '100%', display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
      {/* Payment Methods Strip */}
      <div
        style={{
          width: '100%',
          backgroundColor: 'var(--color-bg-white)',
          padding: '12px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <EnebaMark size={18} />
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-text-dark)' }}>Eneba Wallet</span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#635BFF' }}>Stripe</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#1434CB' }}>VISA</span>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#EB001B' }}>Mastercard</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: '#000' }}>Apple Pay</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: '#000' }}>G Pay</span>
      </div>

      {/* Main Indigo Footer Body — Necessary Working Links Only */}
      <div className="eneba-footer" style={{ paddingLeft: 20, paddingRight: 20 }}>
        <div className="eneba-container" style={{ gap: 'var(--space-12)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-12)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <span className="eneba-footer-heading">Marketplace</span>
              <Link to="/" className="eneba-footer-link">Home</Link>
              <Link to="/store" className="eneba-footer-link">All Products</Link>
              <Link to="/store?type=game" className="eneba-footer-link">Games</Link>
              <Link to="/store?type=giftcard" className="eneba-footer-link">Gift Cards</Link>
              <Link to="/wishlist" className="eneba-footer-link">Wishlist</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <span className="eneba-footer-heading">My Account</span>
              <Link to="/account" className="eneba-footer-link">Account Overview</Link>
              <Link to="/wallet" className="eneba-footer-link">Wallet &amp; Cashback</Link>
              <Link to="/orders" className="eneba-footer-link">Orders &amp; Keys Library</Link>
              <Link to="/enebium" className="eneba-footer-link">Enebium Club</Link>
              <Link to="/settings" className="eneba-footer-link">Settings &amp; 2FA</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <span className="eneba-footer-heading">Checkout &amp; Access</span>
              <Link to="/cart" className="eneba-footer-link">Shopping Cart</Link>
              <Link to="/checkout" className="eneba-footer-link">Stripe Checkout</Link>
              <Link to="/login" className="eneba-footer-link">Sign In with Google</Link>
              <Link to="/loading-errors" className="eneba-footer-link">Network Status</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start', gap: 12 }}>
              <span className="eneba-footer-heading" style={{ marginBottom: 0 }}>Region &amp; Currency</span>
              <button
                type="button"
                onClick={() => setLocaleModalOpen(true)}
                style={{
                  height: 40,
                  padding: '0 16px',
                  border: '1px solid #fff',
                  backgroundColor: 'transparent',
                  color: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                <img src="/assets/0d979506.svg" alt="LT" style={{ width: 16, height: 12, borderRadius: 999, objectFit: 'cover' }} />
                <span>{user.country} · {user.language} | {user.currency}</span>
              </button>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--color-border-subtle)', paddingTop: 16, fontSize: 11, color: 'var(--color-text-muted)', lineHeight: '17px' }}>
            &copy; {new Date().getFullYear()} Eneba Marketplace. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
