import { parseFormatSpec } from './seriesFormat';

/**
 * How a number tile shows its value, as a choice a person makes in plain words - number, percent, currency,
 * duration - and the format text the widgets read (the chart format vocabulary of viz/seriesFormat.ts:
 * integer | decimal:N | percent:N | currency:CCC[:N] | duration:ms|s | compact:N).
 *
 * One model for the widget editor's "Display" and the properties panels of the KPI tile (stat) and the big
 * number (bignumber), so a rate of 0.00867 reads "0.87 %" in both (the stat tile used to
 * print it raw).
 */

export type NumberKind = '' | 'number' | 'integer' | 'decimal' | 'percent' | 'currency' | 'duration' | 'compact';

export interface NumberChoice {
  /** '' = automatic: the format the data brings (a chart query's column format), else as delivered */
  kind: NumberKind;
  /** decimals 0-8; undefined = the format's default */
  decimals?: number;
  /** currency: ISO code */
  currency?: string;
  /** duration: the unit the value is in */
  unit?: 'ms' | 's';
}

export const NUMBER_KINDS: NumberKind[] = ['', 'number', 'integer', 'decimal', 'percent', 'currency', 'duration', 'compact'];
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY'];

const decimalsOf = (n: unknown): number | undefined => {
  const v = Number(n);
  return Number.isInteger(v) && v >= 0 && v <= 8 && String(n).trim() !== '' ? v : undefined;
};

/** The format text of a choice ('' = automatic). 'number' has no format text of its own: 0 or 2 decimals. */
export const formatTextOf = (c: NumberChoice): string => {
  const d = decimalsOf(c.decimals);
  switch (c.kind) {
    case 'integer':
      return 'integer';
    case 'decimal':
      return `decimal:${d ?? 2}`;
    case 'percent':
      return d === undefined ? 'percent' : `percent:${d}`;
    case 'compact':
      return d === undefined ? 'compact' : `compact:${d}`;
    case 'currency':
      return `currency:${(c.currency || '').toUpperCase()}${d === undefined ? '' : `:${d}`}`;
    case 'duration':
      return `duration:${c.unit === 's' ? 's' : 'ms'}`;
    case 'number':
      return 'number';
    default:
      return '';
  }
};

/** The choice behind a format text (unknown text = automatic). */
export const choiceOf = (text: unknown): NumberChoice => {
  if (text === 'number') return { kind: 'number' };
  const spec = parseFormatSpec(text);
  if (!spec) return { kind: '' };
  switch (spec.kind) {
    case 'integer':
      return { kind: 'integer' };
    case 'decimal':
      return { kind: 'decimal', decimals: spec.decimals ?? 2 };
    case 'percent':
      return { kind: 'percent', decimals: spec.decimals };
    case 'compact':
      return { kind: 'compact', decimals: spec.decimals };
    case 'currency':
      return { kind: 'currency', currency: spec.arg, decimals: spec.decimals };
    case 'duration':
      return { kind: 'duration', unit: spec.arg === 's' ? 's' : 'ms' };
    default:
      return { kind: '' };
  }
};

/** Does the choice take decimals? */
export const takesDecimals = (kind: NumberKind): boolean => kind === 'decimal' || kind === 'percent' || kind === 'compact' || kind === 'currency';

/**
 * The big number's own properties for a choice: its format names (number, integer, decimal, percent, compact) with
 * decimals; currency stays number + unit as the builder always wrote it; duration is a format text the big number
 * reads. Every key is written, so a choice taken back also leaves the widget.
 */
export const bignumberProps = (c: NumberChoice): { format: string; decimals: string; unit?: string } => {
  const d = decimalsOf(c.decimals);
  switch (c.kind) {
    case 'number':
    case 'integer':
      return { format: c.kind, decimals: '' };
    case 'decimal':
      return { format: 'decimal', decimals: String(d ?? 2) };
    case 'percent':
    case 'compact':
      return { format: c.kind, decimals: d === undefined ? '' : String(d) };
    case 'currency':
      return { format: d === undefined ? 'number' : 'decimal', decimals: d === undefined ? '' : String(d), unit: (c.currency || '').toUpperCase() };
    case 'duration':
      return { format: formatTextOf(c), decimals: '' };
    default:
      return { format: '', decimals: '' };
  }
};

/** The choice behind the big number's properties. */
export const bignumberChoice = (props: Record<string, unknown>): NumberChoice => {
  const format = String(props.format ?? '');
  const d = decimalsOf(props.decimals);
  const unit = String(props.unit ?? '')
    .trim()
    .toUpperCase();
  if (format.startsWith('duration')) return choiceOf(format);
  if ((format === 'number' || format === 'decimal') && CURRENCIES.includes(unit))
    return { kind: 'currency', currency: unit, decimals: format === 'decimal' ? d : undefined };
  if (format === 'number' || format === 'integer') return { kind: format };
  if (format === 'decimal' || format === 'percent' || format === 'compact') return { kind: format, decimals: d };
  return { kind: '' };
};
