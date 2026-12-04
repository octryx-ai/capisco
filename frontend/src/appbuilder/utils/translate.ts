import i18next from 'i18next';

/**
 * Translation for code outside React components (store slices, helpers).
 * Falls back to the English default with placeholders filled when i18next is not initialised (e.g. in unit tests).
 */
export const translate = (
  key: string,
  defaultValue: string,
  vars: Record<string, string | number> = {}
): string => {
  if (i18next.isInitialized) {
    const out = i18next.t(key, { defaultValue, ...vars });
    if (typeof out === 'string' && out.length > 0) return out;
  }
  return defaultValue.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
    (name in vars ? String(vars[name]) : whole));
};

export default translate;
