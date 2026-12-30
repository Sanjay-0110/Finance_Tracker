import { useSyncExternalStore } from 'react';

const watch = (fn: () => void) => {
  addEventListener('hashchange', fn);
  return () => removeEventListener('hashchange', fn);
};
const read = () => location.hash.replace(/^#\/?/, '');

/** The address after the #, such as "analytics/uk", as a page and what to show on it. */
export function useRoute(): [page: string, detail: string] {
  const [page, detail = ''] = useSyncExternalStore(watch, read).split('/');
  return [page, detail && decode(detail)];
}
function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return '';
  }
}

export const cardLink = (account: string | null) => (account ? `#/analytics/${encodeURIComponent(account)}` : '#/analytics');
