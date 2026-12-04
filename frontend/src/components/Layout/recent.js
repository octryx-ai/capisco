/**
 * The pages this browser opened last, newest first.
 *
 * Kept in localStorage per browser and per user: it is a convenience for
 * getting back to where one was, not a record anybody relies on - so a private
 * window or cleared storage simply starts with an empty list.
 */
const KEY = 'capisco.recent.v1';
const LIMIT = 8;
export const RECENT_EVENT = 'capisco-recent-changed';

const storageKey = (user) => `${KEY}:${user || 'anonymous'}`;

export const readRecent = (user) => {
  try {
    const list = JSON.parse(localStorage.getItem(storageKey(user)) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const recordVisit = (user, entry) => {
  if (!entry?.path || !entry?.title) return;
  try {
    const next = [{ ...entry, at: Date.now() }, ...readRecent(user).filter((e) => e.path !== entry.path)].slice(0, LIMIT);
    localStorage.setItem(storageKey(user), JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_EVENT));
  } catch {
    /* storage unavailable - nothing to remember */
  }
};

export const relativeTime = (at, now = Date.now()) => {
  const minutes = Math.round((now - at) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
};
