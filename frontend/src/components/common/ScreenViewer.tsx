import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

export type ViewportMode = 'auto' | 'desktop' | 'mobile';

interface ScreenViewerProps {
  desktop: React.ReactNode;
  mobile?: React.ReactNode;
  portal?: boolean;
  viewportMode: ViewportMode;
}

const ROUTE_BY_LABEL: Record<string, string> = {
  'cheap games': '/store',
  'software': '/store',
  'egift cards': '/store',
  'categories': '/store',
  'show all': '/store',
  'see all': '/store',
  'view offers': '/product',
  'add to cart': '/cart',
  'buy now': '/checkout',
  'proceed to checkout': '/checkout',
  'pay with stripe': '/checkout',
  'confirm & pay €35.10': '/key-reveal',
  'confirm & pay': '/key-reveal',
  'back to marketplace': '/',
  'log in': '/login',
  'register': '/register',
  'create account': '/register',
  'wishlist': '/wishlist',
  'favorites': '/wishlist',
  'enebium': '/enebium',
  'loyalty program': '/enebium',
  'my account': '/account',
  'overview': '/account',
  'balance': '/wallet',
  'eneba wallet': '/wallet',
  'account overview': '/wallet',
  'transactions': '/wallet',
  'cashback': '/wallet',
  'orders': '/orders',
  'keys library': '/orders',
  'my keys (2)': '/orders',
  'settings': '/settings',
  'my details': '/settings',
  'linked accounts': '/settings',
  'two-factor authentication': '/settings',
  'sort and filter': '/store/filter',
  'show results (1000+)': '/store',
  'continue with google': '/account',
};

export function ScreenViewer({ desktop, mobile, portal = false, viewportMode }: ScreenViewerProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [desktop, mobile]);

  const handleDelegatedClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const anchorOrBtn = target.closest('a, button') as HTMLElement | null;
    if (!anchorOrBtn) return;

    const aria = (anchorOrBtn.getAttribute('aria-label') || '').toLowerCase();
    const text = (anchorOrBtn.textContent || '').trim().toLowerCase();

    if (anchorOrBtn.tagName === 'A') {
      const href = anchorOrBtn.getAttribute('href') || '';
      if (href === '#' || href.startsWith('#') || href === '' || href.startsWith('http://') === false) {
        e.preventDefault();
      }
    }

    if (aria === 'wishlist' || text === 'wishlist' || text === 'favorites') {
      navigate('/wishlist');
      return;
    }
    if (aria === 'cart' || aria === 'my shopping cart') {
      navigate('/cart');
      return;
    }
    if (aria === 'menu') {
      navigate('/avatar-drawer');
      return;
    }
    if (anchorOrBtn.getAttribute('name') === 'Logo Link' || text === 'eneba') {
      navigate('/');
      return;
    }

    for (const [label, path] of Object.entries(ROUTE_BY_LABEL)) {
      if (text === label || (label.length >= 6 && text.startsWith(label))) {
        navigate(path);
        return;
      }
    }

    if (anchorOrBtn.closest('.eneba-card')) {
      navigate('/product');
    }
  };

  const showMobileOnly = viewportMode === 'mobile' && Boolean(mobile);
  const showDesktopFrame = viewportMode !== 'mobile' || !mobile;

  return (
    <div
      ref={containerRef}
      onClick={handleDelegatedClick}
      className={`weft-viewport-shell ${portal ? 'weft-viewport-shell--portal' : ''}`}
    >
      {showDesktopFrame && (
        <div
          className={`weft-desktop-frame ${viewportMode === 'auto' && mobile ? 'weft-desktop-frame--has-mobile' : ''}`}
        >
          {desktop}
        </div>
      )}
      {mobile && (viewportMode === 'mobile' || viewportMode === 'auto') && (
        <div
          className="weft-mobile-frame"
          style={showMobileOnly ? { display: 'flex', marginTop: 16, marginBottom: 32, boxShadow: '0 20px 50px rgba(0,0,0,0.45)' } : undefined}
        >
          {mobile}
        </div>
      )}
    </div>
  );
}
