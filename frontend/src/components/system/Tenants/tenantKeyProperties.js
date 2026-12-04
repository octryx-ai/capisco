import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';

/**
 * The tenant properties that can carry a tenant key: a tenant column of a data
 * source (or a parent record) may hold the value of one of these instead of the
 * tenant's data id.
 *
 * Only single-valued properties with a stable key qualify - the server refers to
 * the property by its key, and a list of values cannot be compared to a column.
 */
export function keyProperties(list) {
  return (Array.isArray(list) ? list : [])
    .filter(p => p && p.key && (p.cardinality || 'one') === 'one');
}

/**
 * Loads the definitions once (from the tenant properties API); empty while loading or on error.
 *
 * The auth helpers are read through a ref: a caller whose helpers are not
 * memoised would otherwise re-run the effect on every render, and every load
 * renders again - an endless loop of requests.
 */
export function useTenantKeyProperties(enabled = true) {
  const auth = useAuth() || {};
  const authRef = useRef(auth);
  authRef.current = auth;
  const [properties, setProperties] = useState([]);
  useEffect(() => {
    const { getBackendUrl, getApiHeaders } = authRef.current;
    if (!enabled || !getBackendUrl || !getApiHeaders) return undefined;
    let alive = true;
    fetch(`${getBackendUrl()}/api/tenant-properties`, { headers: getApiHeaders() })
      .then(response => (response.ok ? response.json() : []))
      .then(data => { if (alive) setProperties(keyProperties(data)); })
      .catch(() => { if (alive) setProperties([]); });
    return () => { alive = false; };
  }, [enabled]);
  return properties;
}

/**
 * The options of a property picker. A stored key that is no longer defined is
 * kept as an option of its own, marked as unknown - otherwise the select would
 * silently show the first property while the server keeps the old key (and
 * matches no tenant).
 */
export function propertyOptions(properties, selectedKey, unknownLabel) {
  const options = properties.map(p => ({ value: p.key, label: `${p.name} (${p.key})` }));
  if (selectedKey && !properties.some(p => p.key === selectedKey)) {
    options.push({ value: selectedKey, label: `${selectedKey} — ${unknownLabel}` });
  }
  return options;
}
