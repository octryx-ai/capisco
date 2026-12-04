import axios from 'axios';
/**
 * Shared fetching of reference data (menu, applications, languages, theme): concurrent requests for the same thing are
 * merged into one, and answers are kept briefly. Login, logout and every successful axios write (POST, PUT, PATCH,
 * DELETE) discard the cache.
 */
import { earlyFetch } from '../services/earlyResponses';

const running = new Map();
const stored = new Map();

const DEFAULT_TTL = 30000;

export const cachedGet = async (url, headers = {}, ttl = DEFAULT_TTL) => {
  const nowTs = Date.now();

  const present = stored.get(url);
  if (present && nowTs - present.time < ttl) {
    return present.payload;
  }

  const inFlight = running.get(url);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    try {
      const response = await earlyFetch(url, { headers });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = await response.json();
      // Stored under `time`, the name the lookup above reads.
      stored.set(url, { time: Date.now(), payload });
      return payload;
    } finally {
      running.delete(url);
    }
  })();

  running.set(url, promise);
  return promise;
};

/** Forget selectively after a change (e.g. the menu after editing). */
export const invalidate = (fragment) => {
  for (const entryKey of [...stored.keys()]) {
    if (!fragment || entryKey.includes(fragment)) {
      stored.delete(entryKey);
    }
  }
};

/** On login and logout: discard everything. */
export const clearApiCache = () => {
  stored.clear();
  running.clear();
};


/** After a successful write the reference data may be stale: forget all of it. */
const WRITES = new Set(['post', 'put', 'patch', 'delete']);
export const forgetAfterWrite = (response) => {
  if (WRITES.has(String(response?.config?.method || '').toLowerCase())) clearApiCache();
  return response;
};
if (axios?.interceptors?.response) axios.interceptors.response.use(forgetAfterWrite);
