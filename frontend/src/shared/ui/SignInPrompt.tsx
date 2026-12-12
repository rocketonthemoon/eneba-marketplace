import { useSession } from '../session/session';
import { StatusModal } from './StatusModal';
import { LockIcon } from './EnebaIcons';

/**
 * "Sign in to continue" (edge case 3.2, api-conventions.md §6): shown instead
 * of calling the API when a signed-out buyer saves or adds a product. Signing
 * in comes back to this page.
 */
export function SignInPrompt({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const { signIn } = useSession();
  return (
    <StatusModal
      icon={<LockIcon size={30} />}
      tag="SIGN IN TO CONTINUE"
      title={title}
      message={message}
      actions={[
        { label: 'Sign in with Google', onClick: () => signIn() },
        { label: 'Not now', variant: 'outline', onClick: onClose },
      ]}
    />
  );
}
