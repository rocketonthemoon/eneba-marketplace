import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { MessageKey } from './en';
import { textIn } from './dictionaries';
import { I18nContext, type I18n } from './i18n';
import { langFromPath, withLang } from './routing';
import { startLanguage, type Lang, type Params } from './translate';

const STORAGE_KEY = 'eneba_lang';

function storedLanguage(): unknown {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function remember(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Private mode: the choice lasts until the tab closes.
  }
}

/**
 * The UI language is the URL's first segment (/en/..., /lt/...). A path with
 * none is sent to the preferred language (see LangGate). The preference is the
 * last language used in this browser; a signed-in buyer's saved one wins.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [preferred, setPreferred] = useState<Lang>(() => startLanguage(undefined, storedLanguage()));
  const lang = langFromPath(location.pathname) ?? preferred;

  // The language a page was opened in becomes this browser's preference.
  useEffect(() => {
    const inUrl = langFromPath(location.pathname);
    if (inUrl && inUrl !== preferred) {
      setPreferred(inUrl);
      remember(inUrl);
    }
  }, [location.pathname, preferred]);

  // Screen readers and the browser's spell check follow the language.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback(
    (next: Lang) => {
      setPreferred(next);
      remember(next);
      // The same page in the other language: only the prefix changes, no reload.
      void navigate(withLang(location.pathname + location.search + location.hash, next), { replace: true });
    },
    [navigate, location.pathname, location.search, location.hash],
  );

  const t = useCallback((key: MessageKey, params?: Params) => textIn(lang, key, params), [lang]);

  const value = useMemo<I18n>(() => ({ lang, preferred, t, setLang }), [lang, preferred, t, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
