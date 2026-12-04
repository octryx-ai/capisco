/** Explicit presentation only: amounts already arrive in major currency units. */
export interface CurrencyPrecision {
  numberPrecision?: 'fixed' | 'currency';
  currencyField?: string;
  currencyCode?: string;
  /** Explicit workbench presentation rules, centrally configured on a shared profile. */
  currencyDecimals?: Record<string, number>;
  numberLocale?: string;
}

const numericText = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
let currencies: Set<string> | undefined;
const formatters = new Map<string, Intl.NumberFormat>();
const precisionByCode = new Map<string, number>();

function minorUnits(raw: unknown): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return undefined;
  // NumberFormat accepts invented three-letter codes. The runtime catalogue
  // prevents an unknown code silently acquiring its generic two-digit default.
  const supported = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  if (!supported) return undefined;
  currencies ??= new Set(supported('currency'));
  if (!currencies.has(code)) return undefined;
  let digits = precisionByCode.get(code);
  if (digits === undefined) {
    digits = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
    precisionByCode.set(code, digits);
  }
  return digits;
}

/** Valid bounded overrides only; an empty map explicitly clears existing rules. */
export function validCurrencyDecimals(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).slice(0, 200).filter(([code, digits]) =>
    /^[A-Z]{3}$/.test(code) && typeof digits === 'number' && Number.isInteger(digits) && digits >= 0 && digits <= 8));
}

/** Missing/invalid currency or unsafe numbers remain exactly as supplied. */
export function currencyAmountText(raw: unknown, config: CurrencyPrecision, row?: Record<string, unknown> | null, language = 'en'): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const text = String(raw);
  if (typeof raw !== 'number' && typeof raw !== 'string' || !numericText.test(text.trim())) return text;
  // A numeric-looking identity must not lose leading zeros through conversion.
  if (typeof raw === 'string' && /^[+-]?0\d/.test(text.trim())) return text;
  const numeric = Number(raw);
  if (!Number.isFinite(numeric) || Math.abs(numeric) > Number.MAX_SAFE_INTEGER) return text;
  const code = config.currencyField ? row?.[config.currencyField] : config.currencyCode;
  try {
    if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code.trim().toUpperCase())) return text;
    const keyCode = code.trim().toUpperCase();
    const override = config.currencyDecimals && Object.prototype.hasOwnProperty.call(config.currencyDecimals, keyCode)
      ? config.currencyDecimals[keyCode] : undefined;
    // The configured map is also the profile's explicit code catalogue: genuine
    // accounting units such as CLF may be absent from supportedValuesOf().
    const digits = typeof override === 'number' && Number.isInteger(override) && override >= 0 && override <= 8 ? override : minorUnits(code);
    if (digits === undefined) return text;
    const locale = config.numberLocale || language;
    const key = `${locale}|${digits}`;
    let formatter = formatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
      if (formatters.size >= 64) formatters.clear();
      formatters.set(key, formatter);
    }
    return formatter.format(numeric);
  } catch { return text; }
}
