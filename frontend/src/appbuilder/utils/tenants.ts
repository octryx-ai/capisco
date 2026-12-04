import { useEffect, useState } from 'react';
import { getBackendUrl, getAuthHeaders } from './backend';
import { serverError } from '../utils/serverError';

/**
 * Register of visible tenants from `/api/tenants/visible`, the one source for turning tenant ids into names.
 * Not a mapping list (that would be a stale copy ignoring visibility); fetched once per page visit with subscribers.
 */

export interface Tenant {
  externalKey: string;
  name: string;
}

/** externalKey -> name. Empty while not loaded. */
let cache: Map<string, string> | null = null;
let inFlight: Promise<Map<string, string>> | null = null;
/**
 * The signed-in user's own tenant (externalKey), marked `own` by /api/tenants/visible.
 * null means none: an administrator who sees all tenants.
 */
let own: string | null = null;
/**
 * Reason a fetch failed. The display falls back to the number silently, but a
 * select field that stays empty with no explanation would be a riddle - there
 * the reason is shown.
 */
let failure: string | null = null;
const listeners = new Set<() => void>();

export const subscribeTenants = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/**
 * Loads the visible tenants once.
 * If the fetch fails the register stays empty, so the number keeps showing as a deliberate fallback.
 */
export const ensureTenants = (): Promise<Map<string, string>> => {
  if (cache) return Promise.resolve(cache);
  if (inFlight) return inFlight;
  if (typeof fetch !== 'function') return Promise.resolve(new Map());

  inFlight = fetch(`${getBackendUrl()}/api/tenants/visible`, {
    headers: getAuthHeaders(false),
    credentials: 'include'
  })
    .then(async (resp) => {
      if (!resp.ok) throw await serverError(resp);
      return resp.json();
    })
    .then((rows: any) => {
      const map = new Map<string, string>();
      let ownKey: string | null = null;
      (Array.isArray(rows) ? rows : []).forEach((r: any) => {
        // Without an externalKey the tenant appears under no value in the
        // business data - so it can never be matched there either.
        if (r?.externalKey === undefined || r?.externalKey === null || String(r.externalKey) === '') return;
        map.set(String(r.externalKey), String(r.name ?? r.externalKey));
        if (r?.own === true) ownKey = String(r.externalKey);
      });
      cache = map;
      own = ownKey;
      failure = null;
      inFlight = null;
      listeners.forEach((cb) => cb());
      return map;
    })
    .catch((e) => {
      cache = new Map();
      // Without an answer the own tenant is unknown. An old value would be
      // more dangerous here than none: it would preset the filter with a tenant
      // that this session may not carry at all.
      own = null;
      failure = e instanceof Error ? e.message : String(e);
      inFlight = null;
      listeners.forEach((cb) => cb());
      return cache;
    });
  return inFlight;
};

/** The reason, if the fetch failed. */
export const tenantError = (): string | null => failure;

/**
 * The user's own tenant as a filter value (externalKey), or null.
 * null means an administrator without a tenant, for whom "all" is the right default.
 */
export const ownTenant = (): string | null => own;

/** A tenant's name, if the register already knows it. */
export const tenantName = (externalKey: any): string | undefined => {
  if (externalKey === undefined || externalKey === null || String(externalKey) === '') return undefined;
  return cache?.get(String(externalKey));
};

/**
 * Display text for a tenant id: the name with the id in brackets, since the number is what appears in data and exports.
 * If the register is not loaded or lacks the id, the number stands alone while the fetch is kicked off.
 */
export const tenantDisplay = (externalKey: any): string => {
  if (externalKey === undefined || externalKey === null) return '';
  const raw = String(externalKey);
  if (raw === '') return '';
  if (!cache) {
    void ensureTenants();
    return raw;
  }
  const name = cache.get(raw);
  return name ? `${name} (${raw})` : raw;
};

/** Options for select fields: value = externalKey, text = name. */
export const tenantOptions = (): Array<{ value: string; label: string }> =>
  cache ? [...cache.entries()].map(([value, label]) => ({ value, label })) : [];

/** Is the register loaded (an empty result counts as loaded too)? */
export const tenantsLoaded = (): boolean => cache !== null;

/**
 * Makes sure the register is loaded and redraws the component once it is there.
 *
 * <p>Needed because the resolution itself is synchronous (tile titles are
 * assembled while rendering): without this subscription the number drawn first
 * would stay until some other event touched the tile.
 */
export const useTenants = (enabled: boolean = true): boolean => {
  const [loaded, setLoaded] = useState<boolean>(tenantsLoaded);
  useEffect(() => {
    // "enabled" keeps the fetch away from pages that display no tenant at all
    // - otherwise every table and every chart would fetch the register.
    if (!enabled) return;
    let cancelled = false;
    const unsub = subscribeTenants(() => {
      if (!cancelled) setLoaded(true);
    });
    void ensureTenants().then(() => {
      if (!cancelled) setLoaded(true);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [enabled]);
  return loaded;
};

/** Does a template refer to a tenant name at all? */
export const needsTenants = (template: string | undefined | null): boolean =>
  !!template && template.includes('${tenant.');

/** For tests only: reset the register. */
export const _resetTenants = (): void => {
  cache = null;
  inFlight = null;
  failure = null;
  own = null;
};
