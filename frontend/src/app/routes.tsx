import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage, RequireAuth } from '@/features/auth';
// The cart provider is in the main bundle already (providers.tsx), so its page is imported directly.
import { CartPage } from '@/features/cart';
// The wishlist is in the main bundle already: every product card shows its heart.
import { WishlistPage } from '@/features/wishlist';
import { PageSkeleton } from '@/shared/ui/PageSkeleton';

// One chunk per feature, loaded the first time one of its pages is opened.
const catalog = () => import('@/features/catalog');
const HomePage = lazy(() => catalog().then((m) => ({ default: m.HomePage })));
const StoreCatalogPage = lazy(() => catalog().then((m) => ({ default: m.StoreCatalogPage })));
const ProductDetailPage = lazy(() => catalog().then((m) => ({ default: m.ProductDetailPage })));
const checkout = () => import('@/features/checkout');
const CheckoutPage = lazy(() => checkout().then((m) => ({ default: m.CheckoutPage })));
const ConfirmationPage = lazy(() => checkout().then((m) => ({ default: m.ConfirmationPage })));
const KeyRevealPage = lazy(() => import('@/features/orders').then((m) => ({ default: m.KeyRevealPage })));
const account = () => import('@/features/account');
const AccountOverviewPage = lazy(() => account().then((m) => ({ default: m.AccountOverviewPage })));
const WalletPage = lazy(() => account().then((m) => ({ default: m.WalletPage })));
const OrdersKeysPage = lazy(() => account().then((m) => ({ default: m.OrdersKeysPage })));
const SettingsPage = lazy(() => account().then((m) => ({ default: m.SettingsPage })));
const EnebiumPage = lazy(() => import('@/deferred/EnebiumPage').then((m) => ({ default: m.EnebiumPage })));
const LoadingErrorPage = lazy(() => import('@/shared/ui/LoadingErrorPage').then((m) => ({ default: m.LoadingErrorPage })));

/**
 * Every page. The guarded ones (US-1.4, api-conventions.md §6) sit under
 * RequireAuth, the exact list of api-conventions.md §6.
 */
export function AppRoutes() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/store" element={<StoreCatalogPage />} />
        <Route path="/store/filter" element={<StoreCatalogPage />} />
        <Route path="/product" element={<Navigate to="/store" replace />} />
        <Route path="/product/:slug" element={<ProductDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/key-reveal" element={<KeyRevealPage />} />
        <Route path="/enebium" element={<EnebiumPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/loading-errors" element={<LoadingErrorPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders" element={<OrdersKeysPage />} />
          <Route path="/orders/:id/confirmation" element={<ConfirmationPage />} />
          <Route path="/account" element={<AccountOverviewPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<HomePage />} />
      </Routes>
    </Suspense>
  );
}
