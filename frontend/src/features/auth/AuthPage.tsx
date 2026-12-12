import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useSession } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { EnebaLogo } from '@/shared/ui/EnebaIcons';
import { PageSkeleton } from '@/shared/ui/PageSkeleton';
import { loginErrorMessage, safeReturnPath } from './returnPath';

/**
 * /login: Google sign-in only (US-1.1). `?return_to=` is where to go after
 * sign-in (US-1.4); `?error=` is a code from a failed sign-in.
 */
export function LoginPage() {
  const [params] = useSearchParams();
  const { state, signIn } = useSession();
  const { user, setLocaleModalOpen } = useApp();
  const returnTo = safeReturnPath(params.get('return_to'));
  const error = loginErrorMessage(params.get('error'));

  if (state.status === 'loading') return <PageSkeleton />;
  if (state.status === 'signedIn') return <Navigate to={returnTo} replace />;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg-card)', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Link to="/" style={{ textDecoration: 'none' }}><EnebaLogo width={132} height={41} /></Link>
        <button
          type="button"
          onClick={() => setLocaleModalOpen(true)}
          style={{ background: 'transparent', border: 'none', color: 'var(--color-text-secondary)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <img src="/assets/0d979506.svg" alt="LT" style={{ width: 16, height: 12, borderRadius: 2 }} />
          <span>{user.country} · {user.language} | {user.currency}</span>
        </button>
      </div>

      <div style={{ maxWidth: 1080, width: '100%', margin: '32px auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 40, flexWrap: 'wrap' }}>
        <div style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: 48, fontWeight: 800, lineHeight: '54px', margin: 0 }}>
            Hi!<br />It’s nice to see you!
          </h1>
          <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginTop: 14 }}>
            Sign in with Google to see your wishlist, cart, orders and keys.
          </p>
        </div>

        <div style={{ width: 380, maxWidth: '100%', backgroundColor: 'var(--color-bg-primary)', padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Log in</h2>
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            New here? Signing in with Google creates your account.
          </span>

          {error && (
            <div role="alert" style={{ border: '1px solid var(--color-danger)', backgroundColor: 'rgba(231, 106, 140, 0.14)', padding: '10px 12px', fontSize: 13, fontWeight: 700 }}>
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => signIn(returnTo)}
            style={{ width: '100%', height: 44, backgroundColor: '#fff', color: '#000', border: 'none', fontSize: 14, fontWeight: 800 }}
          >
            G · Continue with Google
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 20, fontSize: 12, color: 'var(--color-text-secondary)', flexWrap: 'wrap' }}>
        <span>Terms &amp; Conditions</span>
        <span>Privacy notice</span>
        <span>Copyright © 2026 Eneba. All Rights Reserved.</span>
      </div>
    </div>
  );
}
