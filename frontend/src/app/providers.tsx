import type { ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@/features/auth';
import { AppProvider } from '@/shared/state/AppContext';

/**
 * Everything every page needs. Order matters: auth navigates (router) and
 * shows toasts (app state).
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthProvider>{children}</AuthProvider>
      </AppProvider>
    </BrowserRouter>
  );
}
