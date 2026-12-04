import {
  AG_GRID_LOCALE_DE, AG_GRID_LOCALE_ES, AG_GRID_LOCALE_FR, AG_GRID_LOCALE_IT, AG_GRID_LOCALE_NL, AG_GRID_LOCALE_PL,
  AG_GRID_LOCALE_PT
} from '@ag-grid-community/locale';
import { translate } from '../../../utils/translate';

/**
 * AG Grid's own texts per UI language: the locale objects AG Grid ships. A language without an entry gets
 * AG Grid's built-in English - those texts are never translated by hand here.
 */
const GRID_LOCALES: Record<string, Record<string, string>> = {
  de: AG_GRID_LOCALE_DE,
  es: AG_GRID_LOCALE_ES,
  fr: AG_GRID_LOCALE_FR,
  it: AG_GRID_LOCALE_IT,
  nl: AG_GRID_LOCALE_NL,
  pl: AG_GRID_LOCALE_PL,
  pt: AG_GRID_LOCALE_PT,
};

/** Base code of a UI language ("fr-CA", "FR_fr" -> "fr"); '' if it is not one. */
const baseLanguage = (language: string): string =>
  /^([a-z]{2,3})(?:[-_]|$)/i.exec(language || '')?.[1]?.toLowerCase() || '';

/**
 * AG Grid's labels; with `truncated` the word `of` becomes "of at least". The pager then reads "1 to 25 of at least
 * 200" when the load limit was hit instead of implying a total.
 */
export const getAgGridLocaleText = (
  language: string,
  truncated = false
): Record<string, string> | undefined => {
  const gridLanguage = agGridLanguage(language);
  const locale = GRID_LOCALES[gridLanguage];
  if (!truncated) return locale;
  return { ...(locale || {}), of: translate('aggrid.pager.ofAtLeast', 'of at least', { lng: gridLanguage }) };
};

/** The grid language: the base code when AG Grid has a locale for it, otherwise English.
 * Regional variants share one grid instance. */
export const agGridLanguage = (language: string): string => {
  const base = baseLanguage(language);
  return GRID_LOCALES[base] ? base : 'en';
};
