import { useCallback, useRef } from 'react';
import { apiRequest } from '../api/client';
import { useSession, type User } from '../session/session';
import { useApp } from '../state/AppContext';
import { textIn } from './dictionaries';
import { useI18n } from './i18n';
import type { Lang } from './translate';

/**
 * Switches the language (US-6.3): the UI changes at once, with no reload, then
 * a signed-in buyer's choice is saved with PATCH /api/account. If the save
 * fails the UI keeps the new language and a toast says it wasn't saved.
 */
export function useChangeLanguage(): (lang: Lang) => Promise<void> {
  const { lang: current, setLang } = useI18n();
  const { state, updateUser } = useSession();
  const { showToast } = useApp();
  const seqRef = useRef(0);

  return useCallback(
    async (lang: Lang) => {
      if (lang === current) return;
      const seq = ++seqRef.current;
      setLang(lang);
      if (state.status !== 'signedIn') return;
      try {
        const body = await apiRequest<{ user: User }>('/account', { method: 'PATCH', body: { language: lang } });
        if (seqRef.current === seq) updateUser(body.user);
      } catch {
        if (seqRef.current === seq) showToast(textIn(lang, 'language.saveFailed'));
      }
    },
    [current, setLang, state.status, updateUser, showToast],
  );
}
