import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@/features/auth';
import { CartProvider } from '@/features/cart';
import { WishlistProvider } from '@/features/wishlist';
import { HeaderSlotsContext, type HeaderSlots } from '@/shared/layout/headerSlots';
import { AppProvider } from '@/shared/state/AppContext';

// The search box comes with the catalog chunk, so it is loaded lazily too.
const HeaderSearch = lazy(() => import('@/features/catalog').then((m) => ({ default: m.HeaderSearch })));

function LazyHeaderSearch() {
  return (
    <Suspense fallback={<div style={{ flex: 1, maxWidth: 550 }} />}>
      <HeaderSearch />
    </Suspense>
  );
}

const headerSlots: HeaderSlots = { Search: LazyHeaderSearch };

/**
 * Everything every page needs. Order matters: auth navigates (router) and
 * shows toasts (app state); the wishlist and the cart follow the signed-in
 * user (auth).
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>
              <HeaderSlotsContext.Provider value={headerSlots}>{children}</HeaderSlotsContext.Provider>
            </CartProvider>
          </WishlistProvider>
        </AuthProvider>
      </AppProvider>
    </BrowserRouter>
  );
}
