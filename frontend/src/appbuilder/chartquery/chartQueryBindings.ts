import { resolveAll, sqlPlaceholderValue } from '../utils/textResolve';
import { chartCrossFilterValues } from '../crossfilter/state';
import type { QueryLike } from '../crossfilter/model';

/**
 * The page values a chart query sends (body.values of /pages/{id}/chart and /chart/preview), derived from the query's
 * `params` placeholders exactly like SQL triggers, e.g. { "tenant": "${filter.tenant}" }. A single-placeholder param
 * keeps its raw value (lists stay lists), anything else becomes text, and empty values are left out so the server drops
 * that filter unless it is required.
 */
export type ChartParams = Record<string, string | number | boolean | null>;

const SINGLE = /^\s*\$\{([^}]+)\}\s*$/;

const scalar = (v: unknown): v is string | number | boolean =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

export const resolveChartValues = (
  params: ChartParams | undefined,
  row?: Record<string, any> | null
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, template] of Object.entries(params || {})) {
    if (template === null || template === undefined) continue;
    if (typeof template !== 'string') { out[key] = template; continue; }
    const single = SINGLE.exec(template);
    let value: unknown;
    if (single) {
      value = sqlPlaceholderValue(single[1].trim(), row).value;
      if (Array.isArray(value)) {
        const list = value.filter(scalar).filter(item => !(typeof item === 'string' && item.trim() === ''));
        value = list.length ? list : undefined;
      } else if (value !== undefined && value !== null && !scalar(value)) {
        value = undefined;
      }
    } else {
      value = resolveAll(template, row);
    }
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) continue;
    out[key] = value;
  }
  return out;
};

/**
 * Everything a chart query sends: its own page values, plus the page's cross-filters (`cf.<field>`) when its
 * description takes them (`crossFilter: true`) and the page has cross-filtering on (crossfilter/model.ts).
 */
export const chartValuesOf = (
  def: QueryLike & { params?: ChartParams },
  row?: Record<string, any> | null
): Record<string, unknown> => ({ ...resolveChartValues(def.params, row), ...chartCrossFilterValues(def) });

/** The placeholder text of a binding: page filter "tenant" -> "${filter.tenant}", "param.case" -> "${param.case}". */
export const bindingTemplate = (binding: string): string => {
  const b = binding.trim();
  if (/^(filter|param|input|row)\./.test(b)) return b.startsWith('row.') ? '${' + b.slice(4) + '}' : '${' + b + '}';
  return '${filter.' + b + '}';
};

/** The binding a param template stands for, the inverse of bindingTemplate (null when it is not one placeholder). */
export const bindingOf = (template: unknown): string | null => {
  if (typeof template !== 'string') return null;
  const m = SINGLE.exec(template);
  if (!m) return null;
  const name = m[1].trim();
  if (/^(filter|param|input)\./.test(name)) return name;
  return 'row.' + name;
};

/** A stable, readable param name for a binding: filter.tenant -> tenant, param.case -> param_case, row.x -> row_x. */
export const paramNameOf = (binding: string): string => {
  const b = binding.trim();
  const plain = b.startsWith('filter.') ? b.slice('filter.'.length) : b;
  return plain.replace(/[^A-Za-z0-9_]/g, '_');
};
