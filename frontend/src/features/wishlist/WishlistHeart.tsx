import { useState } from 'react';
import { useI18n } from '@/shared/i18n/i18n';
import { useSession } from '@/shared/session/session';
import { HeartIcon } from '@/shared/ui/EnebaIcons';
import { SignInPrompt } from '@/shared/ui/SignInPrompt';
import { useWishlist } from './WishlistProvider';

type Layout = 'desktop' | 'mobile' | 'detail';

/**
 * The heart on product cards and the product page (US-3.1, US-3.2). Filled
 * when saved; a click flips it at once. Signed out, it asks to sign in
 * instead of calling the API (edge case 3.2).
 */
export function WishlistHeart({ productId, title, layout }: { productId: string; title: string; layout: Layout }) {
  const { state } = useSession();
  const { ids, toggle } = useWishlist();
  const [prompt, setPrompt] = useState(false);
  const { t } = useI18n();
  const saved = ids.has(productId);
  const label = saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`;

  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (state.status !== 'signedIn') setPrompt(true);
    else toggle(productId, title);
  };

  const style: React.CSSProperties =
    layout === 'desktop'
      ? {
          position: 'absolute',
          top: 0,
          right: 12,
          width: 34,
          height: 44,
          border: 'none',
          paddingBottom: 6,
          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
          backgroundColor: saved ? 'var(--color-danger)' : 'rgba(20, 12, 42, 0.52)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: saved ? 1 : 0,
          transition: 'opacity 0.16s ease, background-color 0.16s ease',
          zIndex: 5,
        }
      : layout === 'mobile'
        ? { width: 28, height: 28, background: 'transparent', border: 'none', color: saved ? 'var(--color-danger)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }
        : { width: 44, height: 44, background: 'transparent', border: '1px solid var(--color-border-white)', color: saved ? 'var(--color-danger)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' };

  return (
    <>
      <button type="button" aria-label={label} aria-pressed={saved} className={layout === 'desktop' ? 'eneba-card-hover-corner' : undefined} onClick={onClick} style={style}>
        <HeartIcon size={layout === 'desktop' ? 17 : 20} filled={saved} />
      </button>
      {prompt && (
        <SignInPrompt
          title={t('wishlist.signInTitle')}
          message={t('wishlist.signInMessage')}
          onClose={() => setPrompt(false)}
        />
      )}
    </>
  );
}
