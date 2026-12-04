import i18next from 'i18next';

/**
 * Formatting locale (Intl.NumberFormat / Intl.DateTimeFormat) for a UI language.
 *
 * This is formatting, not translation: a bare language code gets its most
 * common region (en -> en-US, fr -> fr-FR, ja -> ja-JP ...), a code with a
 * region and every other language pass through as they are - Intl knows them.
 */
const SPECIAL: Record<string, string> = {
  en: 'en-US', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', ja: 'ja-JP', ko: 'ko-KR',
  nl: 'nl-NL', pl: 'pl-PL', pt: 'pt-BR', sv: 'sv-SE', zh: 'zh-CN'
};

export const intlLocale = (language?: string | null): string => {
  const code = (language || 'en').trim() || 'en';
  if (code.includes('-')) return code;
  return SPECIAL[code.toLowerCase()] || code;
};

/** The formatting locale of the current UI language. */
export const uiLocale = (): string => intlLocale(i18next?.resolvedLanguage || i18next?.language);

/**
 * Date locale for a UI language: English shows day-month order (en-GB), every
 * other language its own formatting locale.
 */
export const dateLocale = (language?: string | null): string => {
  const base = String(language || 'en').split('-')[0].toLowerCase();
  return base === 'en' ? 'en-GB' : intlLocale(language);
};

/** The date locale of the current UI language. */
export const uiDateLocale = (): string => dateLocale(i18next?.resolvedLanguage || i18next?.language);

export default intlLocale;
