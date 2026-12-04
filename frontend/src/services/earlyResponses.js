/*
 * Answers that index.html started before the app (window.__capiscoEarly) so a page appears within a second: behind a
 * trusted sign-in proxy the session, texts and page layout load in parallel with the bundle. Each answer is used once
 * and only while fresh; otherwise the normal request runs.
 */
const FRESH_MS = 15000;

/** The early answer for METHOD url (absolute, or relative to the backend), or null. */
export function takeEarly(method, url) {
  const store = typeof window !== 'undefined' ? window.__capiscoEarly : null;
  if (!store) return null;
  const base = window.__APP_BACKEND_URL__ || '';
  const path = base && url.startsWith(base) ? url.slice(base.length) : url;
  const key = `${method} ${path}`;
  const entry = store[key];
  if (!entry) return null;
  delete store[key];
  if (Date.now() - entry.at > FRESH_MS) return null;
  return entry.promise.then(answer => (answer && answer.ok ? answer : null), () => null);
}

/** Like fetch(url, init), but served from the early answer when there is one. */
export async function earlyFetch(url, init) {
  const early = takeEarly((init && init.method) || 'GET', url);
  const answer = early ? await early : null;
  if (answer) return new Response(answer.body, { status: answer.status, headers: { 'Content-Type': answer.type || 'application/json' } });
  return fetch(url, init);
}
