// Tells other tabs about sign-out (edge case 1.4), over BroadcastChannel.

export type AuthMessage = { type: 'signedOut' } | { type: 'expired' };

const NAME = 'eneba-auth';

export function isAuthMessage(data: unknown): data is AuthMessage {
  const type = (data as { type?: unknown } | null)?.type;
  return type === 'signedOut' || type === 'expired';
}

/** Opens the channel, or null in a browser without BroadcastChannel. */
export function openAuthChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
}
