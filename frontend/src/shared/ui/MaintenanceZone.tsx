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

/**
 * Wraps out-of-MVP content (see specification/project-structure.md §4).
 * The content stays visible, but any attempt to use it — click, Enter/Space,
 * focusing a field, submitting a form — is blocked and shows an
 * "under maintenance" warning instead.
 */
export function MaintenanceZone({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const block = (event: SyntheticEvent) => {
    if (!isInteractive(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(true);
  };

  return (
    <>
      <div
        onPointerDownCapture={block}
        onClickCapture={block}
        onSubmitCapture={block}
        onKeyDownCapture={(event) => {
          if (event.key === 'Enter' || event.key === ' ') block(event);
        }}
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) {
            event.target.blur();
            setOpen(true);
          }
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
          actions={[
            { label: t('common.gotIt'), onClick: () => setOpen(false) },
            {
              label: t('common.goHome'),
              variant: 'outline',
              onClick: () => {
                setOpen(false);
                navigate('/');
              },
            },
          ]}
        />
      )}
    </>
  );
}
