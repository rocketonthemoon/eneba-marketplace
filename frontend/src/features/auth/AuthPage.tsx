import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../shared/state/AppContext';
import { EnebaLogo } from '../../shared/ui/EnebaIcons';

export function AuthPage({ mode = 'login' }: { mode?: 'login' | 'register' }) {
  const navigate = useNavigate();
  const { user, setLocaleModalOpen, signInWithGoogle, signInWithMagicLink } = useApp();
  const [email, setEmail] = useState('');

  const handleGoogle = () => {
    signInWithGoogle();
    navigate('/account');
  };

  const handleEmail = (e: React.FormEvent) => {
    e.preventDefault();
    signInWithMagicLink(email);
    navigate('/account');
  };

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
            Sign in with Google to access your Eneba Wallet, Cashback, Orders, Keys Library, and Settings.
          </p>
        </div>

        <div style={{ width: 380, maxWidth: '100%', backgroundColor: 'var(--color-bg-primary)', padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
            {mode === 'login' ? 'Log in' : 'Create account'}
          </h2>
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            {mode === 'login' ? (
              <>New user? <Link to="/register" style={{ color: 'var(--color-yellow)', fontWeight: 800, textDecoration: 'none' }}>Create account</Link></>
            ) : (
              <>Already have an account? <Link to="/login" style={{ color: 'var(--color-yellow)', fontWeight: 800, textDecoration: 'none' }}>Log in</Link></>
            )}
          </span>

          <button
            type="button"
            onClick={handleGoogle}
            style={{ width: '100%', height: 44, backgroundColor: '#fff', color: '#000', border: 'none', fontSize: 14, fontWeight: 800 }}
          >
            G · Continue with Google
          </button>

          <button
            type="button"
            onClick={handleGoogle}
            style={{ width: '100%', height: 44, backgroundColor: '#000', color: '#fff', border: 'none', fontSize: 14, fontWeight: 800 }}
          >
            Continue with Apple
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-border-subtle)' }} />
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>or</span>
            <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-border-subtle)' }} />
          </div>

          <form onSubmit={handleEmail} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              style={{ height: 44, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', padding: '0 12px', color: '#fff', fontSize: 13 }}
            />
            <button type="submit" className="eneba-btn-primary" style={{ height: 44 }}>
              Get magic link
            </button>
          </form>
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
