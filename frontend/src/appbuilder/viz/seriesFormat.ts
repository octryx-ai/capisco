import i18next from 'i18next';
import type { FormatProfiles } from '../utils/formatProfiles';
import { currencyAmountText } from '../utils/currencyAmount';
import { uiLocale } from '../../utils/intlLocale';
import { axisTick, formatCompact, formatDateTime, formatDelta, formatNumber, formatPercent, toNumber } from './format';

/**
 * The format of one series or axis as a short text: integer | decimal[:N] | percent[:N] | percent_raw[:N] | compact[:N]
 * | delta[:N] | currency[:CCC][:N] | duration:ms|s | date | datetime | time | month | profile:<id>. Anything unknown is
 * not an error: parseFormatSpec gives null and the caller keeps its previous rendering.
 */
export type FormatKind =
  | 'integer' | 'decimal' | 'percent' | 'percent_raw' | 'compact' | 'delta'
  | 'currency' | 'duration' | 'date' | 'datetime' | 'time' | 'month' | 'profile';

export interface FormatSpec {
  kind: FormatKind;
  decimals?: number;
  /** currency: ISO code; duration: unit (ms | s); profile: the profile id. */
  arg?: string;
}

export interface FormatContext {
  profiles?: FormatProfiles;
  /** The data row - a profile with currencyField reads its code from here. */
  row?: Record<string, unknown> | null;
}

const DECIMALS = /^[0-8]$/;

/** Reads a format text; null when it is empty or not understood. */
export const parseFormatSpec = (raw: unknown): FormatSpec | null => {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text) return null;
  const [head, a, b] = text.split(':');
  const kind = head.toLowerCase();
  const dec = (v: string | undefined) => (v !== undefined && DECIMALS.test(v) ? Number(v) : undefined);
  switch (kind) {
    case 'integer':
      return a === undefined ? { kind: 'integer' } : null;
    case 'decimal': case 'percent': case 'percent_raw': case 'compact': case 'delta': {
      if (a !== undefined && dec(a) === undefined) return null;
      return { kind: kind as FormatKind, decimals: dec(a) };
    }
    case 'currency': {
      if (a && !/^[A-Za-z]{3}$/.test(a)) return null;
      if (b !== undefined && dec(b) === undefined) return null;
      return { kind: 'currency', arg: a ? a.toUpperCase() : undefined, decimals: dec(b) };
    }
    case 'duration':
      return a === 'ms' || a === 's' ? { kind: 'duration', arg: a } : a === undefined ? { kind: 'duration', arg: 'ms' } : null;
    case 'date': case 'datetime': case 'time': case 'month':
      return a === undefined ? { kind: kind as FormatKind } : null;
    case 'profile': {
      const id = text.slice('profile:'.length);
      return /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(id) ? { kind: 'profile', arg: id } : null;
    }
    default:
      return null;
  }
};

const currencyFormatters = new Map<string, Intl.NumberFormat>();
const currencyText = (n: number, code: string, decimals?: number): string => {
  const locale = uiLocale();
  const key = `${locale}|${code}|${decimals ?? ''}`;
  let f = currencyFormatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, {
        style: 'currency', currency: code, currencyDisplay: 'code',
        ...(decimals !== undefined ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : {})
      });
    } catch {
      return `${formatNumber(n, decimals ?? 2)} ${code}`;
    }
    if (currencyFormatters.size > 64) currencyFormatters.clear();
    currencyFormatters.set(key, f);
  }
  return f.format(n);
};

/** 850 ms / 1.2 s / 3.5 min / 2.1 h - a duration reads in the unit it lives in. */
const durationText = (n: number, unit: string): string => {
  const ms = unit === 's' ? n * 1000 : n;
  const abs = Math.abs(ms);
  if (abs < 1000) return `${formatNumber(ms, 0)} ms`;
  if (abs < 60_000) return `${formatNumber(ms / 1000, abs < 10_000 ? 1 : 0)} s`;
  if (abs < 3_600_000) return `${formatNumber(ms / 60_000, 1)} min`;
  return `${formatNumber(ms / 3_600_000, 1)} h`;
};

/** A shared profile: currency rules, fixed decimals with an own locale, or a timestamp. */
const profileText = (value: unknown, id: string, ctx: FormatContext): string | null => {
  const profile = ctx.profiles?.[id];
  if (!profile) return null;
  if (profile.format === 'timestamp') return formatDateTime(value, 'datetime');
  if (profile.numberPrecision === 'currency') {
    const text = currencyAmountText(value, profile, ctx.row ?? null, i18next.language || 'en');
    return text === '' ? '-' : text;
  }
  const n = toNumber(value);
  if (n === null) return value === null || value === undefined || value === '' ? '-' : String(value);
  const decimals = profile.decimals ?? (Number.isInteger(n) ? 0 : 2);
  try {
    return n.toLocaleString(profile.numberLocale || uiLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  } catch {
    return formatNumber(n, decimals);
  }
};

/**
 * A value in its series format. Without a (readable) format the caller's
 * fallback text is returned, so a tile without the new setting renders exactly
 * as before.
 */
export const formatBySpec = (value: unknown, spec: FormatSpec | null, fallback: () => string, ctx: FormatContext = {}): string => {
  if (!spec) return fallback();
  if (Array.isArray(value)) {
    // a band point: [low, high]
    return value.map((v) => formatBySpec(v, spec, () => fallbackNumber(v), ctx)).join(' – ');
  }
  switch (spec.kind) {
    case 'integer': return formatNumber(value, 0);
    case 'decimal': return formatNumber(value, spec.decimals ?? 2);
    case 'percent': return formatPercent(value, spec.decimals ?? 1, true);
    case 'percent_raw': return formatPercent(value, spec.decimals ?? 1, false);
    case 'compact': return formatCompact(value, spec.decimals ?? 1);
    case 'delta': return formatDelta(value, spec.decimals ?? 1);
    case 'currency': {
      const n = toNumber(value);
      if (n === null) return '-';
      return spec.arg ? currencyText(n, spec.arg, spec.decimals) : formatNumber(n, spec.decimals ?? 2);
    }
    case 'duration': {
      const n = toNumber(value);
      return n === null ? '-' : durationText(n, spec.arg || 'ms');
    }
    case 'date': case 'datetime': case 'time': case 'month':
      return formatDateTime(value, spec.kind);
    case 'profile':
      return profileText(value, spec.arg || '', ctx) ?? fallback();
  }
};

const fallbackNumber = (v: unknown): string => {
  const n = toNumber(v);
  return n === null ? '-' : formatNumber(n, Number.isInteger(n) ? 0 : 2);
};

/**
 * Tick text of an axis in a format. Ticks stay short: currency and decimal
 * values use the compact axis rendering (the unit belongs in the axis title),
 * percent stays percent, a duration keeps its unit.
 */
export const axisTickBySpec = (value: unknown, spec: FormatSpec | null, ctx: FormatContext = {}): string => {
  if (!spec) return axisTick(value);
  const n = toNumber(value);
  switch (spec.kind) {
    case 'percent':
      return n === null ? String(value ?? '') : formatPercent(n, Number.isInteger(Math.round(n * 10000) / 100) ? 0 : 1, true);
    case 'percent_raw':
      return n === null ? String(value ?? '') : formatPercent(n, Number.isInteger(n) ? 0 : 1, false);
    case 'duration':
      return n === null ? String(value ?? '') : durationText(n, spec.arg || 'ms');
    case 'date': case 'datetime': case 'time': case 'month':
      return formatDateTime(value, spec.kind);
    case 'delta':
      return formatDelta(value, 0);
    case 'profile': {
      const profile = ctx.profiles?.[spec.arg || ''];
      return profile?.format === 'timestamp' ? formatDateTime(value, 'date') : axisTick(value);
    }
    default:
      return axisTick(value);
  }
};

/** Is the text a format this module understands? (properties panel hint) */
export const isFormatSpec = (raw: unknown): boolean => parseFormatSpec(raw) !== null;
