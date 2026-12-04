// A browser-side ceiling, independent completion per query, with abortable FIFO admission.
let activeRequests = 0;
const queuedRequests: Array<{ signal: AbortSignal; limit: number; start: () => void; abort: () => void }> = [];
// 6 with HTTP/2 and a server pool of 16 per data source (was 4 against a pool of 8).
export const MAX_PARALLEL_QUERIES = 6;

/** Number of page query requests holding a slot right now. */
export const activeRequestCount = (): number => activeRequests;

/** The page's configured concurrency (settings.queryConcurrency), capped at MAX_PARALLEL_QUERIES. */
export const parallelLimitOf = (settings: Record<string, unknown> | undefined): number => {
  const configuredLimit = Number(settings?.queryConcurrency);
  return Number.isInteger(configuredLimit) && configuredLimit >= 1 ? Math.min(MAX_PARALLEL_QUERIES, configuredLimit) : MAX_PARALLEL_QUERIES;
};

/** A request slot: the release function at once when free, else a promise that resolves on admission or rejects on abort. */
export function querySlot(signal: AbortSignal, limit = MAX_PARALLEL_QUERIES): (() => void) | Promise<() => void> {
  const release = () => {
    activeRequests--;
    while (queuedRequests.length && activeRequests < queuedRequests[0].limit) queuedRequests.shift()?.start();
  };
  if (activeRequests < limit && !queuedRequests.length) {
    activeRequests++;
    return release;
  }
  return new Promise((resolve, reject) => {
    const entry = {
      signal,
      limit,
      start: () => {
        signal.removeEventListener('abort', entry.abort);
        activeRequests++;
        resolve(release);
      },
      abort: () => {
        const index = queuedRequests.indexOf(entry);
        if (index >= 0) queuedRequests.splice(index, 1);
        reject(new DOMException('Superseded query', 'AbortError'));
      }
    };
    if (signal.aborted) {
      entry.abort();
      return;
    }
    signal.addEventListener('abort', entry.abort, { once: true });
    queuedRequests.push(entry);
  });
}
