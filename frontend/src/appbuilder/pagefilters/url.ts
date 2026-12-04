import type { HeaderState, PageFiltersDef } from './model';
import { isRangeToken, liveOptionsOf } from './model';

/**
 * The header's choice in the address (`?f.range=24h&f.live=30s&f.tenant=24`, custom ranges as `f.range=A..B`), prefixed
 * "f." to stay apart from page parameters and cross-filters. Written only on a viewer change, with replaceState, so
 * nothing navigates or remounts.
 */
export const URL_PREFIX = 'f.';

/** The state an address carries (only what it names; the rest comes from defaults). */
export const stateFromSearch = (def: PageFiltersDef, search: string): Partial<HeaderState> & { values: Record<string, string> } => {
  const params = new URLSearchParams(search);
  const out: Partial<HeaderState> & { values: Record<string, string> } = { values: {} };
  if (def.time) {
    const token = params.get(URL_PREFIX + def.time.name);
    if (token !== null && isRangeToken(token)) out.time = token;
  }
  if (def.live) {
    const live = params.get(URL_PREFIX + def.live.name);
    if (live !== null && liveOptionsOf(def.live).includes(live)) out.live = live;
  }
  for (const f of def.filters || []) {
    const own = params.get(URL_PREFIX + f.name);
    if (own !== null) { out.values[f.name] = own; continue; }
    // the filter bar's drill-down parameter keeps working after the move into the header
    const legacy = f.urlParam?.trim();
    if (legacy && params.has(legacy)) out.values[f.name] = params.get(legacy) ?? '';
  }
  return out;
};

/** The address with the header's state written in (empty values left out, other parameters untouched). */
export const searchWithState = (search: string, def: PageFiltersDef, state: HeaderState): string => {
  const params = new URLSearchParams(search);
  const set = (name: string, value: string | undefined) => {
    if (value === undefined || value === '') params.delete(URL_PREFIX + name);
    else params.set(URL_PREFIX + name, value);
  };
  if (def.time) set(def.time.name, state.time);
  if (def.live) set(def.live.name, state.live);
  for (const f of def.filters || []) set(f.name, state.values[f.name]);
  const text = params.toString();
  return text ? `?${text}` : '';
};
