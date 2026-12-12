import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ColdStartBanner } from '@/shared/ui/ColdStartBanner';
import { GlobalFeedbackOverlay } from '@/shared/ui/NetworkOverlay';
import { LocaleModal } from '@/shared/i18n/LocaleModal';
import { Providers } from './providers';
import { AppRoutes } from './routes';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

export function App() {
  return (
    <Providers>
      <ScrollToTop />
      <ColdStartBanner />
      <AppRoutes />
      <GlobalFeedbackOverlay />
      <LocaleModal />
    </Providers>
  );
}

export default App;
