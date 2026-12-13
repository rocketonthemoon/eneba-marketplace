import { useRef } from 'react';
import type React from 'react';
import type { MessageKey } from '../i18n/en';
import type { Params } from '../i18n/translate';
import { displayName, initials, type User as SessionUser } from '../session/session';
import { useDialogFocus } from '../ui/useDialogFocus';
import {
  CartIcon,
  CashbackPlusIcon,
  EnebaLogo,
  GamepadIcon,
  GemIcon,
  HeartIcon,
  LogoutIcon,
  SettingsCogIcon,
  UserIcon,
  WalletIcon,
} from '../ui/EnebaIcons';

export type TranslateFn = (key: MessageKey, params?: Params) => string;

interface AvatarMenuRow {
  id: string;
  label: string;
  path: string;
  icon: React.ReactNode;
  badge?: string;
}

function buildAvatarMenuRows(totalWallet: number, t: TranslateFn): AvatarMenuRow[] {
  return [
    { id: 'wishlist', label: t('header.menu.wishlist'), path: '/wishlist', icon: <HeartIcon size={18} /> },
    { id: 'account', label: t('header.menu.account'), path: '/account', icon: <UserIcon size={18} /> },
    { id: 'settings', label: t('header.menu.settings'), path: '/settings', icon: <SettingsCogIcon size={18} /> },
    { id: 'balance', label: t('header.menu.balance'), path: '/wallet', icon: <WalletIcon size={18} />, badge: `€${totalWallet.toFixed(2)}` },
    { id: 'enebium', label: t('header.menu.enebium'), path: '/enebium', icon: <GemIcon size={18} /> },
    { id: 'cashback', label: t('header.menu.cashback'), path: '/wallet?tab=cashback', icon: <CashbackPlusIcon size={18} /> },
    { id: 'orders', label: t('header.menu.orders'), path: '/orders', icon: <CartIcon size={18} /> },
    { id: 'keys', label: t('header.menu.keys'), path: '/keys', icon: <GamepadIcon size={18} /> },
  ];
}

export interface AvatarMenuProps {
  me: SessionUser;
  totalWallet: number;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectPath: (path: string) => void;
  onSignOut: () => void;
  t: TranslateFn;
}

export function DesktopAvatarPopover({ me, totalWallet, triggerRef, onClose, onSelectPath, onSignOut, t }: AvatarMenuProps) {
  const rows = buildAvatarMenuRows(totalWallet, t);
  const popoverRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: true, containerRef: popoverRef, triggerRef, isModal: false, onClose });

  return (
    <div
      ref={popoverRef}
      tabIndex={-1}
      role="dialog"
      aria-label={t('header.accountMenu')}
      style={{
        position: 'absolute',
        top: 48,
        right: 0,
        width: 290,
        backgroundColor: 'var(--color-portal-popover)',
        boxShadow: 'var(--shadow-dropdown)',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        zIndex: 85,
      }}
    >
      <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>
          {initials(me)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 800, overflowWrap: 'anywhere' }}>{displayName(me)}</span>
          <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', overflowWrap: 'anywhere' }}>{me.email}</span>
        </div>
      </div>

      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onSelectPath(row.path)}
          style={{
            height: 41,
            padding: '0 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: row.id === 'wishlist' ? '1px solid var(--color-border-subtle)' : 'none',
            color: '#fff',
            fontSize: 14,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {row.icon}
            <span>{row.label}</span>
          </div>
          {row.badge && <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-cashback)' }}>{row.badge}</span>}
        </button>
      ))}

      <button
        type="button"
        onClick={onSignOut}
        style={{
          height: 41,
          padding: '0 20px',
          background: 'transparent',
          border: 'none',
          color: '#fff',
          fontSize: 14,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <LogoutIcon size={18} />
        <span>{t('header.logout')}</span>
      </button>
    </div>
  );
}

export function MobileAvatarDrawer({ me, totalWallet, triggerRef, onClose, onSelectPath, onSignOut, t }: AvatarMenuProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ open: true, containerRef: drawerRef, triggerRef, isModal: true, onClose });
  const rows = buildAvatarMenuRows(totalWallet, t);

  return (
    <div
      ref={drawerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('header.accountMenu')}
      className="eneba-mobile-only"
      style={{ position: 'fixed', inset: 0, backgroundColor: '#290e67', zIndex: 110, flexDirection: 'column', overflowY: 'auto', color: '#fff' }}
    >
      <div style={{ height: 60, flexShrink: 0, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border-subtle)' }}>
        <EnebaLogo width={100} height={31} />
        <button type="button" aria-label={t('common.close')} onClick={onClose} style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: '#fff', fontSize: 18, fontWeight: 800 }}>
          ✕
        </button>
      </div>
      <div style={{ padding: 20, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--color-border-subtle)' }}>
        <div style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 999, backgroundColor: 'var(--color-bg-tile)', border: '2px solid var(--color-cashback)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
          {initials(me)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 800, overflowWrap: 'anywhere' }}>{displayName(me)}</span>
          <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', overflowWrap: 'anywhere' }}>{me.email}</span>
        </div>
      </div>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onSelectPath(row.path)}
          style={{
            height: 54,
            flexShrink: 0,
            padding: '0 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {row.icon}
            <span>{row.label}</span>
          </span>
          {row.badge && <span style={{ color: 'var(--color-cashback)', fontWeight: 800 }}>{row.badge}</span>}
        </button>
      ))}
      <button
        type="button"
        onClick={onSignOut}
        style={{ height: 54, flexShrink: 0, padding: '0 20px', background: 'transparent', border: 'none', color: 'var(--color-danger-bright)', fontSize: 15, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 12 }}
      >
        <LogoutIcon size={18} />
        <span>{t('header.logout')}</span>
      </button>
    </div>
  );
}
