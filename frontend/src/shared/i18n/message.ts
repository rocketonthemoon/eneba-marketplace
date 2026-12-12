// A sentence chosen by pure code and shown in the current language (pure).
import type { MessageKey } from './en';
import type { Params } from './translate';

/** A dictionary key and its placeholder values: pure functions return this, components translate it. */
export interface Message {
  key: MessageKey;
  params?: Params;
}
