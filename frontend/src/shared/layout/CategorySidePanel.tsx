import { useEffect, useState } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { nameOf } from '@/shared/i18n/named';
import { CATEGORY_MENU_TREE, type CategoryMenuNode } from './categoryMenu';
import { EnebaLogo } from '../ui/EnebaIcons';

interface CategorySidePanelProps {
  open: boolean;
  onClose: () => void;
}

export function CategorySidePanel({ open, onClose }: CategorySidePanelProps) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [menuStack, setMenuStack] = useState<CategoryMenuNode[]>([]);

  useEffect(() => {
    if (!open) {
      setMenuStack([]);
    }
  }, [open]);

  if (!open) return null;

  const activeParent = menuStack.length > 0 ? menuStack[menuStack.length - 1] : null;
  const currentItems = activeParent?.children ?? CATEGORY_MENU_TREE;

  const handleItemClick = (node: CategoryMenuNode) => {
    if (node.children && node.children.length > 0) {
      setMenuStack((prev) => [...prev, node]);
      return;
    }
    onClose();
    navigate(node.path || '/store');
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 5, 41, 0.72)',
        zIndex: 120,
        display: 'flex',
      }}
    >
      <aside
        role="dialog"
        aria-label={activeParent ? nameOf(activeParent, t) : t('menu.categories')}
        onClick={(e) => e.stopPropagation()}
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
        {/* Top bar matching Eneba root vs drill-down submenu */}
        <div
          style={{
            height: 64,
            padding: '0 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: activeParent ? '#3D129C' : '#4618AC',
            borderBottom: activeParent ? '1px solid rgba(255,255,255,0.1)' : 'none',
            flexShrink: 0,
          }}
        >
          {activeParent ? (
            <button
              type="button"
              aria-label={t('menu.back')}
              onClick={() => setMenuStack((prev) => prev.slice(0, -1))}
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

        {/* Scrollable menu items cleanly top-to-bottom without extra language bar */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: '8px 0 24px', display: 'flex', flexDirection: 'column' }}>
          {currentItems.map((item) => {
            const hasChildren = Boolean(item.children && item.children.length > 0);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item)}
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
      </aside>
    </div>
  );
}
