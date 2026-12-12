// Static labels that are either translated or a brand name (pure).
import type { MessageKey } from './en';

/** Named by a dictionary key, or by a brand name that is never translated. */
export type Named = { label: MessageKey; brand?: never } | { brand: string; label?: never };

/** The text of a Named in the current language. */
export function nameOf(named: Named, t: (key: MessageKey) => string): string {
  return named.label !== undefined ? t(named.label) : named.brand;
}
