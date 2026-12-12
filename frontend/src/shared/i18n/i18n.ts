// The current language as every screen reads it (US-6.3).
import { createContext, useContext } from 'react';
import type { MessageKey } from './en';
import type { Lang, Params } from './translate';

export interface I18n {
  /** The language in the URL (or the preferred one for a path that has none yet). */
  lang: Lang;
  /** The last language used in this browser: where a path with no language is sent. */
  preferred: Lang;
  /** The text for `key` in the current language, with `{name}` placeholders filled. */
  t: (key: MessageKey, params?: Params) => string;
  /** Opens the same page in another language, at once. Saving it on the account is useChangeLanguage's job. */
  setLang: (lang: Lang) => void;
}

export const I18nContext = createContext<I18n | null>(null);

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('useI18n must be used inside I18nProvider');
  return i18n;
}
