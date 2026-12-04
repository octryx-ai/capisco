import type { PageQueryDef } from './pageQueryDef';

/** Smallest accepted automatic refresh interval. */
export const MIN_REFRESH_INTERVAL_MS = 5000;
/** Smallest accepted fast refresh interval (only while fastRefreshWhile holds). */
export const MIN_FAST_REFRESH_INTERVAL_MS = 1000;

/** The fast interval while the condition holds on the first row, else null. */
export const fastRefreshIntervalOf = (def: Pick<PageQueryDef, 'fastRefreshIntervalMs' | 'fastRefreshWhile' | 'derive'>): number | null => {
  const value = Number(def.fastRefreshIntervalMs);
  if (def.derive || !def.fastRefreshWhile?.field || !Number.isFinite(value) || value <= 0) return null;
  return Math.max(MIN_FAST_REFRESH_INTERVAL_MS, Math.round(value));
};

/** Does the first row match the fast-refresh condition? */
export const fastRefreshHolds = (def: Pick<PageQueryDef, 'fastRefreshWhile'>, rows: any[] | undefined): boolean => {
  const cond = def.fastRefreshWhile;
  if (!cond?.field || !Array.isArray(rows) || rows.length === 0) return false;
  const value = rows[0]?.[cond.field];
  return (cond.in || []).some((v) => (v ?? '') === (value ?? '') || String(v ?? '') === String(value ?? ''));
};

/** The effective fixed refresh interval, or null when the query does not refresh itself (or the viewer decides). */
export const refreshIntervalOf = (def: Pick<PageQueryDef, 'refreshIntervalMs' | 'derive' | 'refreshFrom'>): number | null => {
  const value = Number(def.refreshIntervalMs);
  if (def.derive || def.refreshFrom || !Number.isFinite(value) || value <= 0) return null;
  return Math.max(MIN_REFRESH_INTERVAL_MS, Math.round(value));
};

/** A live-update filter value as ms: "15s" / "1m" / "2h" / bare seconds; "off", empty or unreadable = null. */
export const liveIntervalOf = (value: unknown): number | null => {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(s|m|h)?\s*$/i.exec(String(value ?? ''));
  if (!match) return null;
  const seconds = Number(match[1]) * ({ s: 1, m: 60, h: 3600 } as Record<string, number>)[(match[2] || 's').toLowerCase()];
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.max(MIN_REFRESH_INTERVAL_MS, Math.round(seconds * 1000));
};
