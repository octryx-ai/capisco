/**
 * A stand-in for i18next's t() in unit tests that mock react-i18next. Tests name the rows they rely on and get them
 * back with {{placeholders}} filled the way i18next fills them.
 */
export type Texts = Record<string, string>;

const fill = (text: string, options?: Record<string, unknown>): string =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, name) =>
    options && name in options ? String(options[name]) : whole);

export const mockT = (texts: Texts = {}) => (key: string, options?: any): string => {
  const text = key in texts ? texts[key]
    : typeof options === 'string' ? options
    : options?.defaultValue ?? key;
  return fill(String(text), typeof options === 'object' ? options : undefined);
};

/** Initialises the global i18next (used by translate() outside React) with these rows. */
export const initI18next = async (language: string, texts: Texts) => {
  const i18next = (await import('i18next')).default;
  if (!i18next.isInitialized) {
    await i18next.init({ lng: 'en', fallbackLng: 'en', initImmediate: false,
      interpolation: { escapeValue: false }, resources: { en: { translation: {} } } });
  }
  i18next.addResourceBundle(language, 'translation', texts, true, true);
  return i18next;
};
