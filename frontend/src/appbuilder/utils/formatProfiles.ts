import type { CurrencyPrecision } from './currencyAmount';
import { validCurrencyDecimals } from './currencyAmount';
import { validDisplayTimeZone } from './dateFormat';
/** Shared presentation defaults. SQL, source queries and permissions never live here. */
export interface FormatProfile extends CurrencyPrecision {
  label?: string;
  format?: 'text' | 'number' | 'timestamp';
  decimals?: number;
  numberLocale?: string;
  dateFormat?: string;
  /** Table display zone for explicit instants. Unset preserves existing timestamp rendering. */
  timeZone?: string;
  align?: 'left' | 'right' | 'center';
  mappingListId?: string;
  referencePresentation?: 'compact' | 'plain';
  referenceLabel?: 'display' | 'text' | 'source';
  referenceLookup?: 'source' | 'source-or-label';
}
export type FormatProfiles = Record<string, FormatProfile>;
export const FORMAT_KEYS = [
  'label',
  'format',
  'decimals',
  'numberLocale',
  'numberPrecision',
  'currencyField',
  'currencyCode',
  'currencyDecimals',
  'dateFormat',
  'timeZone',
  'align',
  'mappingListId',
  'referencePresentation',
  'referenceLabel',
  'referenceLookup'
] as const;
export function validFormatProfiles(value: unknown): FormatProfiles {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const profiles: FormatProfiles = {};
  for (const [key, raw] of Object.entries(value).slice(0, 64)) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const p = raw as Record<string, unknown>;
    const next: FormatProfile = {};
    if (typeof p.label === 'string') next.label = p.label.slice(0, 160);
    if (['text', 'number', 'timestamp'].includes(String(p.format))) next.format = p.format as FormatProfile['format'];
    if (typeof p.decimals === 'number' && Number.isInteger(p.decimals) && p.decimals >= 0 && p.decimals <= 8) next.decimals = p.decimals;
    if (p.numberPrecision === 'fixed' || p.numberPrecision === 'currency') next.numberPrecision = p.numberPrecision;
    if (typeof p.currencyField === 'string' && p.currencyField.length <= 160) next.currencyField = p.currencyField;
    if (typeof p.currencyCode === 'string' && (p.currencyCode === '' || /^[A-Za-z]{3}$/.test(p.currencyCode))) next.currencyCode = p.currencyCode.toUpperCase();
    if (p.currencyDecimals && typeof p.currencyDecimals === 'object' && !Array.isArray(p.currencyDecimals))
      next.currencyDecimals = validCurrencyDecimals(p.currencyDecimals);
    if (typeof p.numberLocale === 'string') {
      try {
        const locale = Intl.getCanonicalLocales(p.numberLocale)[0];
        if (locale) next.numberLocale = locale;
      } catch {
        /* Invalid locale cannot break any linked widget. */
      }
    }
    if (typeof p.dateFormat === 'string' && p.dateFormat.length <= 80) next.dateFormat = p.dateFormat;
    if (typeof p.timeZone === 'string' && p.timeZone.length <= 100 && validDisplayTimeZone(p.timeZone)) next.timeZone = p.timeZone.trim();
    if (['left', 'right', 'center'].includes(String(p.align))) next.align = p.align as FormatProfile['align'];
    if (typeof p.mappingListId === 'string' && /^\d+$/.test(p.mappingListId)) next.mappingListId = p.mappingListId;
    if (['compact', 'plain'].includes(String(p.referencePresentation)))
      next.referencePresentation = p.referencePresentation as FormatProfile['referencePresentation'];
    if (['display', 'text', 'source'].includes(String(p.referenceLabel))) next.referenceLabel = p.referenceLabel as FormatProfile['referenceLabel'];
    if (['source', 'source-or-label'].includes(String(p.referenceLookup))) next.referenceLookup = p.referenceLookup as FormatProfile['referenceLookup'];
    profiles[key] = next;
  }
  return profiles;
}
/** Explicit local values win; choosing a profile never snapshots its values. */
export function inheritFormat<T extends Record<string, any>>(local: T, profiles: FormatProfiles, summary = false): T & Record<string, any> {
  const profile = profiles[local.formatProfileId];
  if (!profile) return local;
  const defaults: Record<string, unknown> = { ...profile };
  if (summary) {
    defaults.type = profile.format;
    delete defaults.format;
    delete defaults.align;
    delete defaults.dateFormat;
  } else {
    defaults.title = profile.label;
    delete defaults.label;
  }
  return { ...defaults, ...local };
}

/** CVT variables retain source identity and explicit nested number overrides. */
export function inheritVariable<T extends Record<string, any>>(local: T, profiles: FormatProfiles): T {
  const p = profiles[local.formatProfileId];
  if (!p) return local;
  const { label, format, decimals, numberLocale, numberPrecision, currencyField, currencyCode, currencyDecimals, dateFormat, align, ...reference } = p;
  return {
    ...reference,
    ...(format ? { valueType: format } : {}),
    ...local,
    formatting: {
      ...(decimals !== undefined ? { number: { decimals } } : {}),
      ...local.formatting,
      ...(decimals !== undefined || numberLocale || numberPrecision || local.formatting?.number
        ? {
            number: {
              decimals,
              ...(numberLocale ? { locale: numberLocale } : {}),
              ...(numberPrecision ? { numberPrecision, currencyField, currencyCode, currencyDecimals } : {}),
              ...local.formatting?.number
            }
          }
        : {})
    }
  };
}
export const DETAIL_STYLE_KEYS = [
  'headerBackgroundColor',
  'headerTextColor',
  'rowBackgroundColor',
  'rowAlternateBackgroundColor',
  'borderColor',
  'minRowHeight',
  'fontSize',
  'labelFontSize',
  'valueFontSize',
  'cellPadding',
  'maxHeight',
  'showHeader',
  'headerFormatMode',
  'labelColumnPercent'
] as const;
export type DetailTableStyle = Partial<Record<(typeof DETAIL_STYLE_KEYS)[number], string | number | boolean>>;
export function validDetailStyle(raw: unknown): DetailTableStyle {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: DetailTableStyle = {};
  const p = raw as Record<string, unknown>;
  for (const key of DETAIL_STYLE_KEYS) {
    const v = p[key];
    if (key === 'showHeader') {
      if (typeof v === 'boolean') out[key] = v;
    } else if (key === 'labelColumnPercent') {
      if (typeof v === 'number' && v >= 10 && v <= 80) out[key] = v;
    } else if (typeof v === 'string' && v.length <= 80) {
      if (key.endsWith('Color') && !/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$|^var\(--apb-[a-z-]+\)$/.test(v)) continue;
      out[key] = v;
    }
  }
  return out;
}

export function resolveDetailStyle(raw: string | undefined, shared: DetailTableStyle | undefined, defaults: object) {
  let local = {};
  try {
    const p = JSON.parse(raw || '{}');
    if (p && typeof p === 'object' && !Array.isArray(p)) local = p;
  } catch {
    /* Preserve existing defaults for malformed local JSON. */
  }
  return { ...defaults, ...validDetailStyle(shared), ...local };
}
