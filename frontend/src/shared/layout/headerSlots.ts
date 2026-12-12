import { createContext, useContext, type ComponentType } from 'react';

/**
 * Parts of the shared header that belong to a feature. `shared/` never imports
 * `features/` (project-structure.md), so `app/` fills these in.
 */
export interface HeaderSlots {
  /** The desktop search box with its autocomplete dropdown. */
  Search: ComponentType | null;
}

export const HeaderSlotsContext = createContext<HeaderSlots>({ Search: null });

export function useHeaderSlots(): HeaderSlots {
  return useContext(HeaderSlotsContext);
}
