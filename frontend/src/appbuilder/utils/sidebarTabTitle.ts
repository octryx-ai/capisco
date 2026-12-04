import { substituteVars } from './textResolve';

/** A display label only; tab identity remains the full route and query string. */
export const resolveSidebarTabTitle = (template: unknown, search: string, fallback: string): string => {
  if (typeof template !== 'string' || !template.trim()) return fallback;
  const params: Record<string, string> = Object.create(null);
  new URLSearchParams(search).forEach((value, key) => { params[key] = value; });
  const placeholders = [...template.matchAll(/\$\{([^}]+)\}/g)];
  // Only the current URL's parameters are supported, never global selection/filter state.
  if (placeholders.some(([, raw]) => {
    const name = raw.trim();
    return !name.startsWith('param.') || !Object.prototype.hasOwnProperty.call(params, name.slice(6)) || !params[name.slice(6)].trim();
  })) return fallback;
  if (template.replace(/\$\{[^}]+\}/g, '').includes('${')) return fallback;
  return substituteVars(template, null, params).trim() || fallback;
};
