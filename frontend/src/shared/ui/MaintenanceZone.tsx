import { useState } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { AlertCircleIcon } from './EnebaIcons';
import { StatusModal } from './StatusModal';

const INTERACTIVE = 'button, a, input, select, textarea, label, summary, [role="button"], [tabindex]';

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE) !== null;
}

const PASS_KEYS = new Set(['Tab', 'Shift', 'Escape']);
const ACTIVATE_KEYS = new Set(['Enter', ' ']);

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

function shouldBlockKeyDown(event: React.KeyboardEvent): boolean {
  if (PASS_KEYS.has(event.key)) return false;
  if (ACTIVATE_KEYS.has(event.key)) return isInteractive(event.target);
  return isEditableTarget(event.target);
}

/**
 * Wraps out-of-MVP content (see specification/project-structure.md §4).
 * The content stays visible and Tab-navigable, while any attempt to activate
 * or edit a control shows an "under maintenance" notice instead.
 */
export function MaintenanceZone({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const block = (event: SyntheticEvent) => {
    if (!isInteractive(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(true);
  };

  return (
    <>
      <div
        onClickCapture={block}
        onSubmitCapture={block}
        onChangeCapture={block}
        onBeforeInputCapture={block}
        onPasteCapture={block}
        onKeyDownCapture={(event) => {
          if (shouldBlockKeyDown(event)) block(event);
        }}
      >
        {children}
      </div>
      {open && (
        <StatusModal
          icon={<AlertCircleIcon size={30} />}
          tag={t('maintenance.tag')}
          title={t('maintenance.title')}
          message={t('maintenance.message')}
          onClose={close}
          actions={[
            { label: t('common.gotIt'), onClick: close },
            {
              label: t('common.goHome'),
              variant: 'outline',
              onClick: () => {
                close();
                navigate('/');
              },
            },
          ]}
        />
      )}
    </>
  );
}
