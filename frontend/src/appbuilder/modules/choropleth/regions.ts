import { canonicalCode } from '../countrycontext/countryModel';
import type { CountryShape } from '../countrycontext/countryModel';

/**
 * First-level regions of a country (states, provinces, prefectures) for the
 * choropleth's "regions" mode: Natural Earth admin-1, one file per country
 * (assets/admin1/<ISO2>.json, public domain, assets/admin1/ADMIN1.md). Each
 * file is its own build chunk, loaded only when a map shows that country -
 * same origin, no external request.
 */
export interface RegionFile {
  country: string;
  /** main body of the country (lon / -lat), e.g. mainland France; null = all regions */
  focus: number[] | null;
  regions: CountryShape[];
}

const loaders = import.meta.glob('../../assets/admin1/*.json', { import: 'default' }) as Record<string, () => Promise<unknown>>;
const byCountry = new Map<string, () => Promise<unknown>>();
Object.entries(loaders).forEach(([path, load]) => {
  const m = /([A-Z]{2})\.json$/.exec(path);
  if (m) byCountry.set(m[1], load);
});

export const regionCountries = (): string[] => [...byCountry.keys()].sort();

const cache = new Map<string, Promise<RegionFile>>();
export const loadRegions = (iso2: string): Promise<RegionFile> => {
  const key = String(iso2 || '').trim().toUpperCase();
  const load = byCountry.get(key);
  if (!load) return Promise.reject(new Error(`no regions for ${key}`));
  let p = cache.get(key);
  if (!p) {
    p = load().then(m => m as RegionFile);
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
};

/**
 * The country of the regions when none is configured: the most frequent prefix
 * of ISO 3166-2 codes (US-CA, US.CA -> US) among the values. Null when the
 * values carry no such prefix (plain names or suffixes need regionCountry).
 */
export const inferCountry = (values: unknown[]): string | null => {
  const counts = new Map<string, number>();
  for (const v of values) {
    const m = /^([A-Z]{2})[-.][A-Z0-9]{1,3}$/.exec(canonicalCode(v));
    if (m && byCountry.has(m[1])) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  counts.forEach((c, k) => { if (c > n) { best = k; n = c; } });
  return best;
};

/**
 * viewBox of the country's main body (padded 6 %), or of all regions, and the
 * horizontal squeeze cos(latitude): the outlines are plain lon / -lat, which
 * at 47° N draws a country half again too wide. The map draws the regions
 * inside scale(k, 1); the viewBox is in those squeezed units.
 */
export const regionView = (file: RegionFile): { viewBox: string; k: number } => {
  const b = file.focus && file.focus.length === 4 ? file.focus : [
    Math.min(...file.regions.map(r => r.bounds[0])), Math.min(...file.regions.map(r => r.bounds[1])),
    Math.max(...file.regions.map(r => r.bounds[2])), Math.max(...file.regions.map(r => r.bounds[3]))];
  const k = Math.max(0.2, Math.cos((Math.abs((b[1] + b[3]) / 2) * Math.PI) / 180));
  const w = Math.max(0.2, (b[2] - b[0]) * k);
  const h = Math.max(0.2, b[3] - b[1]);
  return { viewBox: `${(b[0] * k - w * 0.06).toFixed(3)} ${(b[1] - h * 0.06).toFixed(3)} ${(w * 1.12).toFixed(3)} ${(h * 1.12).toFixed(3)}`, k };
};
