// The translation core (US-6.3, edge case 7.2): pure functions, no React.

export const LANGS = ['en', 'lt'] as const;
export type Lang = (typeof LANGS)[number];

export type Params = Record<string, string | number>;

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'lt';
}

/** Fills `{name}` placeholders; a placeholder with no value is left as written. */
export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : whole,
  );
}

/** The text for `key`, or the key itself when the dictionary lacks it (easy to spot, never blank). */
export function translate(dict: Readonly<Record<string, string>>, key: string, params?: Params): string {
  const template = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
  return template === undefined ? key : interpolate(template, params);
}

/** The language to start in: the account's saved one, then this browser's, then English. */
export function startLanguage(account: unknown, stored: unknown): Lang {
  if (isLang(account)) return account;
  if (isLang(stored)) return stored;
  return 'en';
}

const DATE_FORMATS: Record<Lang, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  lt: new Intl.DateTimeFormat('lt-LT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
};

/** "5 March 2026" / "2026 m. kovo 5 d.", or null for a date that can't be read. */
export function formatDate(iso: string, lang: Lang): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : DATE_FORMATS[lang].format(date);
}

/** The plural forms the dictionaries hold: English uses one and other; Lithuanian also few. */
export type PluralForm = 'one' | 'few' | 'other';

const PLURAL_RULES: Record<Lang, Intl.PluralRules> = {
  en: new Intl.PluralRules('en'),
  lt: new Intl.PluralRules('lt'),
};

/** Which plural form a whole count takes: 1 prekė, 2 prekės, 10 prekių. */
export function pluralForm(lang: Lang, count: number): PluralForm {
  const form = PLURAL_RULES[lang].select(count);
  return form === 'one' || form === 'few' ? form : 'other';
}
