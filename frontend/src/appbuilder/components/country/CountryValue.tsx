import { useTranslation } from 'react-i18next';
import { iso3ToIso2Map } from '../../modules/aggrid/shared/constants';
import { ALPHA3_TO_ALPHA2 } from './countryCodeConversion';
import './countryValue.css';

/*
 * One country, the same everywhere: round flag, name in the viewer's language, and the ISO code small and grey.
 * Flags are bundled images (flag-icons, MIT) loaded on demand, since Windows renders emoji flags as two letters.
 */
const FLAG_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob('/node_modules/flag-icons/flags/1x1/*.svg', { query: '?no-inline', import: 'default', eager: true }) as Record<string, string>
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4).toUpperCase(), url])
);

/** ISO alpha-2 for a numeric (276, 040), alpha-2 (DE) or alpha-3 (DEU) code; null when it is none of these. */
export function countryAlpha2(raw: unknown): string | null {
  const value = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (/^\d{1,3}$/.test(value)) return iso3ToIso2Map[value.padStart(3, '0')] || iso3ToIso2Map[value] || null;
  if (/^[A-Z]{2}$/.test(value)) return value === 'UK' ? 'GB' : value;
  if (/^[A-Z]{3}$/.test(value)) return ALPHA3_TO_ALPHA2[value] || null;
  return null;
}

/** The country code of a mapping-list entry: its source value or one of its alternative source values. */
export function itemCountryCode(item: { sourceValue?: unknown; sourceValues?: unknown[] } | null | undefined): string | null {
  if (!item) return null;
  for (const candidate of [item.sourceValue, ...(Array.isArray(item.sourceValues) ? item.sourceValues : [])]) {
    const code = countryAlpha2(candidate);
    if (code && FLAG_URLS[code]) return code;
  }
  return null;
}

/** The shipped flag picture (URL) of any ISO country code; null when the value is no known country. */
export function countryFlagUrl(raw: unknown): string | null {
  const code = countryAlpha2(raw);
  return code ? FLAG_URLS[code] || null : null;
}

const namesByLanguage = new Map<string, Intl.DisplayNames | null>();
export function countryName(code: string, language: string): string | null {
  const lang = language || 'en';
  if (!namesByLanguage.has(lang)) {
    try {
      namesByLanguage.set(lang, new Intl.DisplayNames([lang, 'en'], { type: 'region' }));
    } catch {
      namesByLanguage.set(lang, null);
    }
  }
  try {
    const name = namesByLanguage.get(lang)?.of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

/**
 * A country value. `value` is any ISO code; `fallbackLabel` is shown when the value is no country (e.g. "unknown");
 * `label` replaces the name when the page sets its own text (a display format).
 */
export function CountryValue({ value, label, fallbackLabel, showCode = true }: { value: unknown; label?: string; fallbackLabel?: string; showCode?: boolean }) {
  const { i18n } = useTranslation();
  const code = countryAlpha2(value);
  if (!code) return <span>{fallbackLabel ?? (value === null || value === undefined || value === '' ? '-' : String(value))}</span>;
  const name = label || countryName(code, i18n.language) || fallbackLabel || code;
  const flag = FLAG_URLS[code];
  return (
    <span className="apb-country" title={`${name} (${code})`}>
      {flag ? (
        <img className="apb-country-flag" src={flag} alt="" width={16} height={16} loading="lazy" decoding="async" />
      ) : (
        <span className="apb-country-flag is-empty" aria-hidden="true" />
      )}
      <span className="apb-country-name">{name}</span>
      {showCode && <span className="apb-country-code">{code}</span>}
    </span>
  );
}
