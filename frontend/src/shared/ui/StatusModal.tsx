import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackdropClose, useDialogFocus } from './useDialogFocus';

export type StatusModalAction = {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'outline';
};

type StatusModalProps = {
  icon: ReactNode;
  tag: string;
  title: string;
  message: string;
  actions: StatusModalAction[];
  onClose?: () => void;
};

/**
 * Full-screen status modal (dark backdrop, red-bordered panel, icon tile, tag,
 * title, message, action buttons). Shared by the network-error overlay and
 * the "under maintenance" warning so both use one design. Rendered into
 * document.body so page-section styles (e.g. the portal theme) can't leak in.
 */
export function StatusModal({ icon, tag, title, message, actions, onClose }: StatusModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdrop = useBackdropClose(onClose);
  useDialogFocus({ open: true, containerRef: panelRef, isModal: true, onClose });

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      {...backdrop}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(21, 7, 52, 0.92)',
        zIndex: 8500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        overflowY: 'auto',
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="eneba-panel"
        style={{ maxWidth: 500, width: '100%', alignItems: 'center', textAlign: 'center', borderColor: 'var(--color-danger)', margin: 'auto' }}
      >
        <div style={{ width: 64, height: 64, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-danger-bright)' }}>
          {icon}
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-danger-bright)' }}>{tag}</span>
        <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{title}</h2>
        <span style={{ fontSize: 13, lineHeight: '20px', color: 'var(--color-text-secondary)' }}>{message}</span>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={action.variant === 'outline' ? 'eneba-btn-outline' : 'eneba-btn-primary'}
              style={{ width: 170, height: 44 }}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
