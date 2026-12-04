/*
 * The path the app is served under ("" standalone, "/<prefix>" behind a proxy), set at runtime via
 * window.__APP_BASE_PATH__ so one image serves both. The shim below prefixes plain fetch and XMLHttpRequest calls to
 * /api, catching every call site including module bundles.
 */

export const BASE_PATH = (window.__APP_BASE_PATH__ || '').replace(/\/+$/, '');

const BACKEND_PATH = /^\/(api|module-ui|oauth2)\//;

/** Prefixes a root-relative backend path; anything else passes untouched. */
export function withBase(url) {
  if (!BASE_PATH || typeof url !== 'string' || !BACKEND_PATH.test(url)) return url;
  return BASE_PATH + url;
}

/** Prefixes a root-relative app path for full page navigation (window.location). */
export function appUrl(path) {
  if (!BASE_PATH || typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return path;
  if (path === BASE_PATH || ['/', '?', '#'].some(separator=>path.startsWith(BASE_PATH + separator))) return path;
  return BASE_PATH + path;
}

/** The browser path without the base - what the app's own routes look like. */
export function stripBase(path) {
  if (!BASE_PATH || typeof path !== 'string') return path;
  if (path === BASE_PATH) return '/';
  return path.startsWith(BASE_PATH + '/') ? path.slice(BASE_PATH.length) : path;
}

if (BASE_PATH && !window.__APP_BASE_SHIM__) {
  window.__APP_BASE_SHIM__ = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string') return originalFetch(withBase(input), init);
    if (input instanceof Request) {
      const url = new URL(input.url);
      if (url.origin === window.location.origin && BACKEND_PATH.test(url.pathname)) {
        return originalFetch(new Request(withBase(url.pathname) + url.search, input), init);
      }
    }
    return originalFetch(input, init);
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function open(method, url, ...rest) {
    return originalOpen.call(this, method, withBase(url), ...rest);
  };

  // Behind a shared reverse proxy every tool shares ONE origin, so localStorage is shared
  // too. "auth_token"/"user_data" are names any tool might use; under a base
  // path they get its namespace (55 call sites, module bundles included).
  const SESSION_KEYS = new Set(['auth_token', 'user_data']);
  const scoped = (key) => (SESSION_KEYS.has(key) ? `${BASE_PATH}:${key}` : key);
  const proto = Storage.prototype;
  const { getItem, setItem, removeItem } = proto;
  proto.getItem = function get(key) { return getItem.call(this, scoped(key)); };
  proto.setItem = function set(key, value) { return setItem.call(this, scoped(key), value); };
  proto.removeItem = function remove(key) { return removeItem.call(this, scoped(key)); };
}
