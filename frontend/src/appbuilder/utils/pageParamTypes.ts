import { getAppBuilderStore } from '../store/storeRegistry';

/** Declared type of a page parameter: text stays a string literal in SQL, number must be a number. */
export type PageParamType = 'text' | 'number';

/** The page setting "paramTypes" (JSON text or object, e.g. {"customer_id":"text"}); unknown types are left out. */
export const parseParamTypes = (raw: unknown): Record<string, PageParamType> => {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, PageParamType> = {};
  for (const [name, type] of Object.entries(value as Record<string, unknown>)) {
    const normal = String(type).toLowerCase();
    if (normal === 'text' || normal === 'number') out[name] = normal;
  }
  return out;
};

/** The declared types of the page being shown or edited. */
export const pageParamTypes = (): Record<string, PageParamType> =>
  parseParamTypes(getAppBuilderStore()?.getState()?.settings?.paramTypes);

/** The page setting with one parameter's type changed; "auto" removes the declaration. */
export const withParamType = (raw: unknown, name: string, type: PageParamType | 'auto'): string => {
  const next = { ...parseParamTypes(raw) };
  if (type === 'auto') delete next[name];
  else next[name] = type;
  return JSON.stringify(next);
};
