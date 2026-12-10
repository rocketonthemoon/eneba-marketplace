import { useEffect } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { GlobalFeedbackOverlay } from './components/common/NetworkOverlay';
import { LocaleModal } from './components/common/LocaleModal';
import { HomePage } from './pages/HomePage';
import { StoreCatalogPage } from './pages/StoreCatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage, CheckoutPage, KeyRevealPage } from './pages/CartCheckoutPages';
import { WishlistPage } from './pages/WishlistPage';
import { AuthPage } from './pages/AuthPage';
import { EnebiumPage } from './pages/EnebiumPage';
import { AccountOverviewPage, OrdersKeysPage, SettingsPage, WalletPage } from './pages/PortalPages';
import { LoadingErrorPage } from './pages/LoadingErrorPage';
import { EnebaDesignSystemComponentStates } from './weft/DesignSystemDesktop';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

function DesignSystemShowcase() {
  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#1f0a4d', color: '#fff' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid #35147b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#150736' }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>Eneba Design System &amp; Component Reference</span>
        <Link
          to="/"
          style={{
            padding: '7px 14px',
            backgroundColor: '#FAD318',
            color: '#000',
            fontSize: 12,
            fontWeight: 800,
            textDecoration: 'none',
          }}
        >
          Back to Marketplace
        </Link>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <EnebaDesignSystemComponentStates />
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/store" element={<StoreCatalogPage />} />
        <Route path="/store/filter" element={<StoreCatalogPage />} />
        <Route path="/product" element={<ProductDetailPage />} />
        <Route path="/product/:slug" element={<ProductDetailPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/key-reveal" element={<KeyRevealPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/enebium" element={<EnebiumPage />} />
        <Route path="/account" element={<AccountOverviewPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/orders" element={<OrdersKeysPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/loading-errors" element={<LoadingErrorPage />} />
        <Route path="/design-system" element={<DesignSystemShowcase />} />
        <Route path="*" element={<HomePage />} />
      </Routes>
      <GlobalFeedbackOverlay />
      <LocaleModal />
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AppProvider>
  );
}

export default App;
