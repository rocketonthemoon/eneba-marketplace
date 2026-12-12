import { useCallback, useEffect, useState } from 'react';
import type { User } from '@/shared/session/session';
import { fetchAccount } from './api';

export type AccountState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; user: User };

/** Loads `GET /api/account` (US-6.1); `retry` loads it again after an error. */
export function useAccount(): { account: AccountState; retry: () => void; setUser: (user: User) => void } {
  const [account, setAccount] = useState<AccountState>({ kind: 'loading' });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchAccount(controller.signal).then(
      (user) => setAccount({ kind: 'ready', user }),
      () => {
        if (!controller.signal.aborted) setAccount({ kind: 'error' });
      },
    );
    return () => controller.abort();
  }, [reload]);

  const retry = useCallback(() => {
    setAccount({ kind: 'loading' });
    setReload((n) => n + 1);
  }, []);

  const setUser = useCallback((user: User) => setAccount({ kind: 'ready', user }), []);

  return { account, retry, setUser };
}
