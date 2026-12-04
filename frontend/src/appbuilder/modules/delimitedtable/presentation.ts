import { FormatProfile, FormatProfiles, inheritFormat } from '../../utils/formatProfiles';
import { recordDate } from '../recordtimeline/recordDate';
import { currencyAmountText } from '../../utils/currencyAmount';
import { formatGridDatePattern, localeDatePattern } from '../../utils/dateFormat';
import { dateLocale } from '../../../utils/intlLocale';

export interface ValueColumn extends FormatProfile {
  name: string;
  label?: string;
  hidden?: boolean;
  formatProfileId?: string;
}

export function readColumns(raw: unknown): ValueColumn[] {
  try {
    const columns = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(columns) ? columns.filter(c => c && typeof c.name === 'string').slice(0, 500) : [];
  } catch {
    return [];
  }
}

/** A header or an explicit cN binds a presentation rule; the CSV stays unchanged. */
export function csvColumns(headers: string[], configured: ValueColumn[], profiles: FormatProfiles, defaultProfile = ''): ValueColumn[] {
  return headers.map((header, index) => {
    const name = `c${index}`;
    const local = configured.find(c => c.name === name) || configured.find(c => c.name === header);
    const effective = inheritFormat({ ...(defaultProfile ? { formatProfileId: defaultProfile } : {}), ...local }, profiles);
    const currencyField = effective.currencyField;
    const currencyIndex =
      typeof currencyField === 'string' && !/^c\d+$/.test(currencyField) && headers.filter(value => value === currencyField).length === 1
        ? headers.indexOf(currencyField)
        : -1;
    return {
      ...effective,
      ...(currencyIndex >= 0 ? { currencyField: `c${currencyIndex}` } : {}),
      name,
      label: local?.label || effective.title || header.trim() || String(index + 1)
    };
  });
}

/** No type inference: customer IDs, leading zeros and unconfigured ratios remain text. */
export function valueText(raw: unknown, column: ValueColumn, language: string, timeZone?: string, row?: Record<string, unknown>): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const text = String(raw);
  if (column.format === 'timestamp') {
    // A field/profile zone opts into the shared strict instant contract. Existing
    // CSVs without that new option retain their established date presentation.
    if (typeof column.timeZone === 'string') {
      return formatGridDatePattern(
        raw,
        column.dateFormat || localeDatePattern('timestamp', dateLocale(language)),
        typeof timeZone === 'string' ? timeZone : column.timeZone
      );
    }
    try {
      return recordDate(raw, language, timeZone, true);
    } catch {
      return text;
    }
  }
  if (column.format !== 'number' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim())) return text;
  if (column.numberPrecision === 'currency') return currencyAmountText(raw, column, row, language);
  const numeric = Number(text);
  // Preserve large integral source values that JS cannot represent exactly.
  if (!Number.isFinite(numeric) || (Number.isInteger(numeric) && !Number.isSafeInteger(numeric))) return text;
  const decimals = column.decimals;
  const options =
    Number.isInteger(decimals) && decimals! >= 0 && decimals! <= 8
      ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
      : { maximumFractionDigits: 8 };
  try {
    return new Intl.NumberFormat(column.numberLocale || language, options).format(numeric);
  } catch {
    return text;
  }
}
