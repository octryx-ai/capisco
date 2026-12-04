/*
 * Runtime state of page query requests, kept outside the store.
 * AbortControllers and promises are not serialisable and do not belong in the Immer draft.
 */

interface CacheEntry {
  sql: string;
  at: number;
}

export const inFlight = new Map<string, Promise<any[]>>();
/**
 * The SQL of the request in flight RIGHT NOW.
 * The cache only learns the SQL once the answer is there, so the dedupe needs this to catch an identical first request.
 */
export const inFlightSql = new Map<string, string>();
export const controllers = new Map<string, AbortController>();
export const inputTimers = new Map<string, ReturnType<typeof setTimeout>>();
export const cache = new Map<string, CacheEntry>();

/** Cancels a pending input debounce for this query. */
export const clearInputTimer = (name:string) => {
  if(inputTimers.has(name)){clearTimeout(inputTimers.get(name));inputTimers.delete(name);}
};

/** Drops everything running or cached for this query. */
export const abandonQuery = (name:string) => {
  clearInputTimer(name);
  controllers.get(name)?.abort();controllers.delete(name);inFlight.delete(name);inFlightSql.delete(name);cache.delete(name);
};
