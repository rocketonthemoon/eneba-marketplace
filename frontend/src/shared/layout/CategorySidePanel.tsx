import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { nameOf } from '@/shared/i18n/named';
import { useDialogFocus, useBackdropClose } from '../ui/useDialogFocus';
import { CATEGORY_MENU_TREE, type CategoryMenuNode } from './categoryMenu';
import { EnebaLogo } from '../ui/EnebaIcons';

interface CategorySidePanelProps {
  open: boolean;
  triggerRef?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

function SidePanelTopBar({
  activeParent,
  onBack,
  onClose,
}: {
  activeParent: CategoryMenuNode | null;
  onBack: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      style={{
        height: 64,
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: activeParent ? '#3D129C' : '#4618AC',
        borderBottom: activeParent ? '1px solid var(--color-border-subtle)' : 'none',
        flexShrink: 0,
      }}
    >
      {activeParent ? (
        <button
          type="button"
          aria-label={t('menu.back')}
          onClick={onBack}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            background: 'transparent',
            border: 'none',
            color: '#fff',
            padding: '6px 0',
            fontSize: 16,
            fontWeight: 800,
            textAlign: 'left',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span>{nameOf(activeParent, t)}</span>
        </button>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 2 }}>
          <EnebaLogo width={104} height={32} />
        </div>
      )}

      <button
        type="button"
        aria-label={t('menu.close')}
        onClick={onClose}
        style={{
          width: 40,
          height: 40,
          marginRight: -8,
          background: 'transparent',
          border: 'none',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <line x1="5" y1="5" x2="19" y2="19" />
          <line x1="19" y1="5" x2="5" y2="19" />
        </svg>
      </button>
    </div>
  );
}

function SidePanelMenuList({ items, onSelect }: { items: CategoryMenuNode[]; onSelect: (node: CategoryMenuNode) => void }) {
  const { t } = useI18n();
  return (
    <nav style={{ flex: 1, overflowY: 'auto', padding: '8px 0 24px', display: 'flex', flexDirection: 'column' }}>
      {items.map((item) => {
        const hasChildren = Boolean(item.children?.length);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            style={{
              minHeight: 44,
              padding: '10px 24px',
              backgroundColor: 'transparent',
              border: 'none',
              color: '#fff',
              fontSize: 15,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textAlign: 'left',
              transition: 'background-color 120ms ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <span>{nameOf(item, t)}</span>
            {hasChildren && (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            )}
          </button>
        );
      })}
    </nav>
  );
}

function clearStack(prev: CategoryMenuNode[]): CategoryMenuNode[] {
  return prev.length === 0 ? prev : [];
}

export function CategorySidePanel({ open, triggerRef, onClose }: CategorySidePanelProps) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [menuStack, setMenuStack] = useState<CategoryMenuNode[]>([]);
  const panelRef = useRef<HTMLElement>(null);
  const backdrop = useBackdropClose(onClose);
  useDialogFocus({ open, containerRef: panelRef, triggerRef, isModal: true, onClose });

  const activeParent = menuStack.length > 0 ? menuStack[menuStack.length - 1] : null;
  const activeParentId = activeParent?.id ?? null;

  useEffect(() => {
    if (!open) {
      setMenuStack(clearStack);
      return;
    }
    const target = panelRef.current?.querySelector<HTMLElement>('button');
    target?.focus();
  }, [open, activeParentId]);

  if (!open) return null;

  const currentItems = activeParent?.children ?? CATEGORY_MENU_TREE;
  const panelTitle = activeParent ? nameOf(activeParent, t) : t('menu.categories');

  const handleItemClick = (node: CategoryMenuNode) => {
    if (node.children?.length) {
      setMenuStack((prev) => [...prev, node]);
      return;
    }
    onClose();
    navigate(node.path || '/store');
  };

  return (
    <div
      {...backdrop}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 5, 41, 0.72)',
        zIndex: 120,
        display: 'flex',
      }}
    >
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={panelTitle}
        style={{
          width: 340,
          maxWidth: '100vw',
          height: '100%',
          backgroundColor: '#4618AC',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          color: '#fff',
          overflow: 'hidden',
        }}
      >
        <SidePanelTopBar
          activeParent={activeParent}
          onBack={() => setMenuStack((prev) => prev.slice(0, -1))}
          onClose={onClose}
        />
        <SidePanelMenuList items={currentItems} onSelect={handleItemClick} />
      </aside>
    </div>
  );
}
