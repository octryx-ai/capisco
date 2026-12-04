import { toDate, toNumber } from '../../viz/format';

/**
 * Data side of the event timeline: rows -> events, label formats, colours per
 * category (inline map, mapping list or palette) and markers. No React.
 */

export interface EventRow {
  id: string;
  time: number;
  label: string;
  category: string;
  row: Record<string, any>;
}

export type LabelFormat = 'text' | 'number' | 'currency' | 'compact' | 'datetime';

export interface LabelOptions {
  format: LabelFormat;
  decimals?: number;
  /** Fixed ISO currency code, or the field holding it per row. */
  currency?: string;
  currencyField?: string;
  locale: string;
}

const numberFormats = new Map<string, Intl.NumberFormat>();
const numberFormat = (locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat => {
  const key = locale + JSON.stringify(options);
  let f = numberFormats.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, options);
    } catch {
      f = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
    }
    numberFormats.set(key, f);
  }
  return f;
};

/** The label text of a value: amounts with currency, numbers with separators, text as it is. */
export function formatLabel(value: unknown, row: Record<string, any>, options: LabelOptions): string {
  if (value === null || value === undefined || value === '') return '';
  const { format, locale } = options;
  if (format === 'text') return String(value);
  if (format === 'datetime') {
    const d = toDate(value);
    return d ? numberLessDate(d, locale) : String(value);
  }
  const n = toNumber(value);
  if (n === null) return String(value);
  const decimals = Number.isFinite(options.decimals) ? Math.max(0, Math.min(6, Number(options.decimals))) : undefined;
  if (format === 'currency') {
    const code = String((options.currencyField ? row?.[options.currencyField] : options.currency) || '')
      .trim()
      .toUpperCase();
    if (/^[A-Z]{3}$/.test(code)) {
      try {
        return numberFormat(locale, {
          style: 'currency',
          currency: code,
          ...(decimals !== undefined ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : {})
        }).format(n);
      } catch {
        /* unknown code: plain number below */
      }
    }
    return numberFormat(locale, { minimumFractionDigits: decimals ?? 2, maximumFractionDigits: decimals ?? 2 }).format(n);
  }
  if (format === 'compact') return numberFormat(locale, { notation: 'compact', maximumFractionDigits: decimals ?? 1 }).format(n);
  return numberFormat(
    locale,
    decimals !== undefined ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : { maximumFractionDigits: 2 }
  ).format(n);
}

const numberLessDate = (d: Date, locale: string) => {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' } as Intl.DateTimeFormatOptions).format(d);
  } catch {
    return d.toISOString();
  }
};

/** Rows -> events; rows without a readable time are counted, not drawn. */
export function toEvents(
  rows: any[],
  fields: { time: string; label?: string; category?: string; id?: string },
  label: LabelOptions
): { events: EventRow[]; skipped: number } {
  const events: EventRow[] = [];
  let skipped = 0;
  (Array.isArray(rows) ? rows : []).forEach((row, index) => {
    if (!row || typeof row !== 'object') {
      skipped += 1;
      return;
    }
    const d = toDate(row[fields.time]);
    if (!d) {
      skipped += 1;
      return;
    }
    const rawId = fields.id ? row[fields.id] : undefined;
    events.push({
      id: rawId !== undefined && rawId !== null && rawId !== '' ? `${String(rawId)}#${index}` : `row-${index}`,
      time: d.getTime(),
      label: fields.label ? formatLabel(row[fields.label], row, label) : '',
      category: fields.category ? String(row[fields.category] ?? '') : '',
      row
    });
  });
  events.sort((a, b) => a.time - b.time);
  return { events, skipped };
}

/** Inline colour map: JSON object category -> colour (status token or CSS colour). */
export function parseColorMap(raw: unknown): Record<string, string> {
  if (!raw) return {};
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(
      Object.entries(o)
        .filter(([, v]) => typeof v === 'string' && v.trim())
        .map(([k, v]) => [k, String(v).trim()])
    );
  } catch {
    return {};
  }
}

/** Only colours that cannot break out of a style attribute. */
export const safeColor = (value: string | undefined | null): string | null => {
  const v = String(value || '').trim();
  return /^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)|[a-zA-Z]{3,30}|var\(--[a-zA-Z0-9-]+\))$/.test(v) ? v : null;
};

export interface MappedCategory {
  label?: string;
  color?: string;
}

/**
 * Colour and legend label of each category, in order of first appearance:
 * the inline map first, then the mapping list, then a fixed palette slot (so
 * a category keeps its colour while others are filtered out).
 */
export function categoryColors(
  categories: string[],
  inline: Record<string, string>,
  mapped: (category: string) => MappedCategory | undefined,
  status: Record<string, string>,
  palette: (index: number) => string
): Map<string, { color: string; label: string }> {
  const result = new Map<string, { color: string; label: string }>();
  categories.forEach((category, index) => {
    const fromList = mapped(category);
    const pinned = inline[category];
    const token = pinned && status[pinned] ? status[pinned] : safeColor(pinned);
    const color = token || safeColor(fromList?.color) || palette(index);
    result.set(category, { color, label: fromList?.label || category });
  });
  return result;
}

export interface MarkerDef {
  label?: string;
  /** 'field' (value of a field of a page query's first row, or of the first event row), 'param', 'now', 'value'. */
  source?: 'field' | 'param' | 'now' | 'value';
  field?: string;
  query?: string;
  param?: string;
  value?: string;
  color?: string;
}

export function parseMarkers(raw: unknown): MarkerDef[] {
  if (!raw) return [];
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(list) ? list.filter(m => m && typeof m === 'object').slice(0, 20) : [];
  } catch {
    return [];
  }
}

/** The instant of a marker, or null when its source has no readable time. */
export function markerTime(
  marker: MarkerDef,
  context: { now: number; params: Record<string, string>; queryRow: (name: string) => Record<string, any> | null; rows: any[] }
): number | null {
  const source = marker.source || (marker.field ? 'field' : marker.param ? 'param' : marker.value ? 'value' : 'now');
  if (source === 'now') return context.now;
  let value: unknown = null;
  if (source === 'param') value = marker.param ? context.params[marker.param] : null;
  else if (source === 'value') value = marker.value;
  else if (source === 'field' && marker.field) {
    const row = marker.query
      ? context.queryRow(marker.query)
      : context.rows.find(r => r && r[marker.field!] !== null && r[marker.field!] !== undefined && r[marker.field!] !== '');
    value = row ? row[marker.field] : null;
  }
  const d = toDate(value);
  return d ? d.getTime() : null;
}

export interface TooltipField {
  field: string;
  label?: string;
  format?: LabelFormat;
}

export function parseTooltipFields(raw: unknown): TooltipField[] {
  if (!raw) return [];
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(list) ? list.filter(f => f && typeof f.field === 'string' && f.field).slice(0, 20) : [];
  } catch {
    return [];
  }
}

/** A boolean widget property: unset keeps the fallback, otherwise true or 'true'. */
export const asBool = (value: unknown, fallback: boolean) =>
  value === undefined || value === null || value === '' ? fallback : value === true || String(value).toLowerCase() === 'true';
