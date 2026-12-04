import { inPageWindow } from './pageWindow';

/** Internal navigation only. Opt-in required parameters keep incomplete rows inert. */
export function internalPageLink(config: any, row: Record<string, unknown> | null | undefined): string | null {
  if (!config || !Number.isSafeInteger(Number(config.pageId)) || Number(config.pageId) <= 0) return null;
  const params = config.params || {}, constants = config.constParams || {};
  if (typeof params !== 'object' || Array.isArray(params) || typeof constants !== 'object' || Array.isArray(constants)) return null;
  const required = config.requiredParams === undefined ? [] : config.requiredParams;
  if (!Array.isArray(required) || required.some(k => typeof k !== 'string' || !/^[A-Za-z_]\w*$/.test(k))) return null;
  const query = new URLSearchParams();
  for (const [name, field] of Object.entries(params)) {
    const value = row?.[String(field)];
    if (value !== undefined && value !== null && String(value).trim() !== '') query.append(name,String(value));
  }
  for (const [name,value] of Object.entries(constants)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') query.append(name,String(value));
  }
  if (required.some(key => query.getAll(key).length !== 1 || !query.get(key)?.trim())) return null;
  // Inside a page window a link stays in the window: its route renders the page without the application frame.
  return `/appbuilder/${Number(config.pageId)}/${inPageWindow() ? 'window' : 'view'}${query.size ? '?'+query : ''}`;
}
