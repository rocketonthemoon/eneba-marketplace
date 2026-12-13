import { useSession } from '../session/session';
import { useI18n } from '@/shared/i18n/i18n';
import { StatusModal } from './StatusModal';
import { LockIcon } from './EnebaIcons';

/**
 * "Sign in to continue" (edge case 3.2, api-conventions.md §6): shown instead
 * of calling the API when a signed-out buyer saves or adds a product. Signing
 * in comes back to this page.
 */
export function SignInPrompt({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const { signIn } = useSession();
  const { t } = useI18n();
  return (
    <StatusModal
      icon={<LockIcon size={30} />}
      tag={t('signIn.tag')}
      title={title}
      message={message}
      onClose={onClose}
      actions={[
        { label: t('signIn.google'), onClick: () => signIn() },
        { label: t('common.notNow'), variant: 'outline', onClick: onClose },
      ]}
    />
  );
}
