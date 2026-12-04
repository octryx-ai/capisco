import { ownTenant } from './tenants';

/**
 * A filter's default on opening the page, either a literal value ("OPEN") or a symbol resolved at runtime (e.g. own tenant).
 * The value comes only from the page configuration, never from code, so without one the filter stays empty.
 */

/** Symbol: the signed-in user's own tenant. */
export const OWN_TENANT = '${tenant.own}';

/**
 * Resolves a configured default.
 *
 * @param configured the value from the filter configuration; if absent there is
 *        no default
 * @returns the value for the input field; an empty string means "nothing
 *          preset", which on a select field is exactly the option "All"
 */
export const resolveFilterDefault = (
  configured: unknown,
  urlParam?: string,
  search = typeof window === 'undefined' ? '' : window.location.search
): string => {
  if (urlParam?.trim()) {
    const params = new URLSearchParams(search);
    // An explicit empty value preserves an intentional "All" drilldown.
    if (params.has(urlParam.trim())) return params.get(urlParam.trim()) ?? '';
  }
  if (configured === undefined || configured === null) return '';
  const text = String(configured);
  if (text === OWN_TENANT) {
    // No own tenant (an administrator who sees all of them): then "all" is the
    // honest default. Singling out one tenant would hide data from them that
    // they are meant to see and want to see.
    return ownTenant() ?? '';
  }
  return text;
};

/** Does this filter configuration carry a default at all? */
export const hasFilterDefault = (configured: unknown): boolean =>
  configured !== undefined && configured !== null && String(configured) !== '';
