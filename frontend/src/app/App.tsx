import { useEffect } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from '../shared/state/AppContext';
import { GlobalFeedbackOverlay } from '../shared/ui/NetworkOverlay';
import { LocaleModal } from '../shared/i18n/LocaleModal';
import { HomePage } from '../features/catalog/HomePage';
import { StoreCatalogPage } from '../features/catalog/StoreCatalogPage';
import { ProductDetailPage } from '../features/catalog/ProductDetailPage';
import { CartPage, CheckoutPage, KeyRevealPage } from '../features/checkout/CartCheckoutPages';
import { WishlistPage } from '../features/wishlist/WishlistPage';
import { AuthPage } from '../features/auth/AuthPage';
import { EnebiumPage } from '../deferred/EnebiumPage';
import { AccountOverviewPage, OrdersKeysPage, SettingsPage, WalletPage } from '../features/account/PortalPages';
import { LoadingErrorPage } from '../shared/ui/LoadingErrorPage';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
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
