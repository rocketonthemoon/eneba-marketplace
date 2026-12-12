// The /api/account calls (api-contracts.md "Account", US-6.1, US-6.2).

import { apiRequest } from '@/shared/api/client';
import type { User } from '@/shared/session/session';
import type { ProfilePatch } from './profile';

export async function fetchAccount(signal?: AbortSignal): Promise<User> {
  const body = await apiRequest<{ user: User }>('/account', { signal });
  return body.user;
}

/** Saves the changed fields. A PATCH is never retried automatically (api-conventions.md §7). */
export async function saveAccount(patch: ProfilePatch): Promise<User> {
  const body = await apiRequest<{ user: User }>('/account', { method: 'PATCH', body: patch });
  return body.user;
}
