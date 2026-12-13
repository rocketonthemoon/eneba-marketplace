import { useSyncExternalStore } from 'react';

const MOBILE_MEDIA_QUERY = '(max-width: 860px)';

function subscribeMobileQuery(callback: () => void): () => void {
  const media = window.matchMedia(MOBILE_MEDIA_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function getMobileSnapshot(): boolean {
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

/** Matches the `@media (max-width: 860px)` layout breakpoint used in globals.css. */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribeMobileQuery, getMobileSnapshot, () => false);
}
