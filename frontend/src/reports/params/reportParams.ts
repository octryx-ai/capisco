import type { ReportParameter } from '../model/types';

/**
 * Report parameters between URL (?p.<name>=<value>: period as preset or "from..to" with exclusive end, tenant id,
 * boolean, number or text), form and server. The body of /parameters/resolve and /pdf is { params: { <name>: value } },
 * a period range as {from, to}.
 */

export const PERIOD_PRESETS = [
  'today', 'yesterday', 'last7Days', 'last30Days', 'currentWeek', 'previousWeek', 'currentMonth', 'previousMonth',
  'currentQuarter', 'previousQuarter', 'currentYear', 'previousYear'
] as const;

export type RequestValue = string | number | boolean | { from: string; to: string };
export type ParamRequest = Record<string, RequestValue>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RANGE = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
const PREFIX = 'p.';

/** One URL value as the request value of its parameter; undefined = not usable (left out, the default applies). */
export const parseValue = (param: ReportParameter, raw: string | null | undefined): RequestValue | undefined => {
  if (raw === null || raw === undefined) return undefined;
  const text = String(raw).trim();
  if (text === '') return undefined;
  switch (param.type) {
    case 'period': {
      const range = RANGE.exec(text);
      if (range) return range[1] < range[2] ? { from: range[1], to: range[2] } : undefined;
      return (PERIOD_PRESETS as readonly string[]).includes(text) ? text : undefined;
    }
    case 'tenant':
      return /^\d{1,18}$/.test(text) ? Number(text) : undefined;
    case 'number': {
      const n = Number(text);
      if (!Number.isFinite(n)) return undefined;
      if (param.integer && !Number.isInteger(n)) return undefined;
      return n;
    }
    case 'boolean':
      return text === 'true' ? true : text === 'false' ? false : undefined;
    case 'date':
      return DATE.test(text) ? text : undefined;
    case 'select':
      return !param.options || param.options.some(o => o.value === text) ? text : undefined;
    case 'text':
    default:
      return text.slice(0, 200);
  }
};

/** The request values in a URL query: only declared parameters, unusable values left out. */
export const paramsFromSearch = (params: ReportParameter[], search: string | URLSearchParams): ParamRequest => {
  const query = typeof search === 'string' ? new URLSearchParams(search) : search;
  const out: ParamRequest = {};
  params.forEach(p => {
    const value = parseValue(p, query.get(PREFIX + p.name));
    if (value !== undefined) out[p.name] = value;
  });
  return out;
};

/** The URL text of one request value. */
export const formatValue = (value: RequestValue): string =>
  typeof value === 'object' ? `${value.from}..${value.to}` : String(value);

/** ?p.<name>=… for the values (empty / unset ones left out). */
export const searchFromParams = (values: ParamRequest, extra: Record<string, string | undefined> = {}): string => {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([name, value]) => {
    if (value === undefined || value === null || value === '') return;
    query.set(PREFIX + name, formatValue(value));
  });
  Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== '') query.set(k, v); });
  const text = query.toString();
  return text ? `?${text}` : '';
};

/** Form state -> request: a text field per parameter; empty = the default applies. */
export const paramsFromForm = (params: ReportParameter[], form: Record<string, string>): ParamRequest => {
  const out: ParamRequest = {};
  params.forEach(p => {
    const value = parseValue(p, form[p.name]);
    if (value !== undefined) out[p.name] = value;
  });
  return out;
};

/** Request -> form state. */
export const formFromParams = (params: ReportParameter[], values: ParamRequest): Record<string, string> => {
  const form: Record<string, string> = {};
  params.forEach(p => {
    const value = values[p.name];
    form[p.name] = value === undefined ? '' : formatValue(value);
  });
  return form;
};

/**
 * The resolved parameters as the texts read them: {{report.<name>.label}}, {{report.<name>.name}},
 * {{report.title}}. Header and footer blocks read the same object.
 */
export const reportBindingContext = (
  parameters: Record<string, any> | undefined,
  extra: { title?: string; generatedAt?: string } = {}
): Record<string, any> => ({ ...(parameters || {}), ...extra });

/** The parameter a period / tenant block shows: the named one, else the first of its type. */
export const parameterFor = (params: ReportParameter[], type: 'period' | 'tenant', name?: string): ReportParameter | undefined =>
  (name ? params.find(p => p.name === name && p.type === type) : undefined) || params.find(p => p.type === type);
