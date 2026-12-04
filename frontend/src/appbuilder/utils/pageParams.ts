import { useAppBuilderStore } from '../store';
import { getPageParams } from './textResolve';

/**
 * Page parameters written by the page itself (e.g. a row click selecting `modelResultId`), kept in the URL so queries using `${param.<name>}` re-run.
 * Uses replaceState, so the back button does not undo a selection and the page does not remount.
 */
export const PAGE_PARAM_NAME = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const MAX_VALUE = 200;

export const setPageParam = (name: string, value: unknown): boolean => {
  if (typeof window === 'undefined' || !PAGE_PARAM_NAME.test(name)) return false;
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (text.length > MAX_VALUE) return false;
  const current = getPageParams();
  if ((current[name] ?? '') === text) return false;
  const next = { ...current };
  if (text) next[name] = text; else delete next[name];
  (window as any).appBuilderPageParams = next;
  try {
    const url = new URL(window.location.href);
    if (text) url.searchParams.set(name, text); else url.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', url);
  } catch { /* the in-memory parameter still applies */ }
  useAppBuilderStore.getState().invalidateByTrigger('params');
  document.dispatchEvent(new CustomEvent('page-param-changed', { detail: { name, value: text } }));
  return true;
};

/** Re-runs page queries (all, or the named ones) - the "Refresh" of a page. */
export const refreshPageQueries = async (names?: string[]): Promise<void> => {
  const state = useAppBuilderStore.getState();
  const all = Object.keys(state.pageQueries || {});
  const wanted = names && names.length ? all.filter(n => names.includes(n)) : all;
  await Promise.all(wanted.map(n => state.runPageQuery(n, { force: true })));
};

/**
 * Target of a "go to page" button: a page id or an app path starting with "/", with non-empty parameters appended.
 * Anything else (other origins, javascript:) is refused.
 */
export const pageTarget = (target: string, params?: Record<string, unknown> | null): string | null => {
  const raw = String(target || '').trim();
  let path: string;
  if (/^\d+$/.test(raw)) path = `/appbuilder/${raw}/view`;
  else if (/^\/(?!\/)[A-Za-z0-9/_.~-]*$/.test(raw)) path = raw;
  else return null;
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (!PAGE_PARAM_NAME.test(key) || value === null || value === undefined || String(value).trim() === '') return;
    search.set(key, String(value).trim());
  });
  const query = search.toString();
  return query ? `${path}?${query}` : path;
};
