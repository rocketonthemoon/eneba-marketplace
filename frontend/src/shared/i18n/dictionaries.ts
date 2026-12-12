import { en, type MessageKey } from './en';
import { lt } from './lt';
import { translate, type Lang, type Params } from './translate';

export const DICTIONARIES = { en, lt } as const;

/** The text for `key` in a given language (for a message shown right after a switch). */
export function textIn(lang: Lang, key: MessageKey, params?: Params): string {
  return translate(DICTIONARIES[lang], key, params);
}
