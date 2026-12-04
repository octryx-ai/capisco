import type { FilterTag } from '../shared/types';
import { translate } from '../../../utils/translate';
import { intlLocale } from '../../../../utils/intlLocale';

interface Options {
  columnType: (column: string) => string;
  columnLabel: (column: string) => string;
  language?: string;
  inRangeInclusive?: (column: string) => boolean;
  /** How a ticked value reads (mapping label, tenant name); undefined = the value itself. */
  valueLabel?: (column: string, value: unknown) => string | undefined;
}
interface Description {
  filterType: string;
  operator: string;
  value: unknown;
  valueFrom?: unknown;
  valueTo?: unknown;
  displayValue?: string;
  expression: string;
}
const comparisons: Record<string, string> = {
  equals: '=',
  notEqual: '≠',
  greaterThan: '>',
  greaterThanOrEqual: '≥',
  lessThan: '<',
  lessThanOrEqual: '≤'
};
const operators: Record<string, string> = {
  equals: 'equals',
  notEqual: 'not_equals',
  greaterThan: 'greater_than',
  greaterThanOrEqual: 'greater_than_or_equal',
  lessThan: 'less_than',
  lessThanOrEqual: 'less_than_or_equal',
  contains: 'contains',
  notContains: 'not_contains',
  startsWith: 'starts_with',
  endsWith: 'ends_with',
  inRange: 'between',
  blank: 'is_empty',
  notBlank: 'is_not_empty'
};
/**
 * A calendar day as wall-clock text. English keeps ISO (2026-03-05); every other language uses its own
 * numeric day format (French: 05/03/2026).
 */
const localDay = (year: string, month: string, day: string, language: string): string => {
  if (/^en(?:[-_]|$)/i.test(language)) return `${year}-${month}-${day}`;
  try {
    return new Intl.DateTimeFormat(intlLocale(language), { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(
      Date.UTC(Number(year), Number(month) - 1, Number(day))
    );
  } catch {
    return `${year}-${month}-${day}`;
  }
};
const present = (value: unknown): boolean => value !== null && value !== undefined && value !== '';
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Pure display projection only. It never mutates or translates the actual grid model. */
export function gridFilterTags(model: unknown, options: Options): FilterTag[] {
  if (!record(model)) return [];
  const language = options.language || 'en';
  // Texts follow the language the caller describes the grid in; i18next falls back to English.
  const lng = { lng: language };
  const and = translate('aggrid.filterTag.and', 'AND', lng),
    or = translate('aggrid.filterTag.or', 'OR', lng);
  const unknown = translate('aggrid.filterTag.custom', 'Custom column filter', lng);
  const empty = translate('aggrid.filterTag.empty', 'Empty', lng);
  const scalar = (value: unknown): string => (value === null ? empty : String(value));
  const date = (value: unknown, columnType: string): string => {
    // The grid's date model is wall-clock text. Preserve it; never invent a
    // browser-zone conversion while describing an existing predicate.
    const text = String(value);
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2})(?::(\d{2})(\.\d+)?)?)?$/.exec(text);
    if (!match) return text;
    const day = localDay(match[1], match[2], match[3], language);
    return columnType === 'date' || !match[4]
      ? day
      : `${day} ${match[4]}${match[6] || (match[5] && match[5] !== '00') ? ':' + match[5] + (match[6] || '') : ''}`;
  };
  return Object.entries(model).flatMap(([column, raw]) => {
    if (!record(raw)) return [];
    const columnType = options.columnType(column),
      columnLabel = options.columnLabel(column);
    const fallback = (): Description => ({ filterType: 'custom', operator: 'custom', value: unknown, displayValue: unknown, expression: unknown });
    const describe = (entry: unknown, inheritedFamily = ''): Description => {
      if (!record(entry)) return fallback();
      const family = String(entry.filterType || inheritedFamily);
      const conditions = Array.isArray(entry.conditions)
        ? entry.conditions
        : [entry.condition1, entry.condition2].filter(part => part !== null && part !== undefined);
      if (conditions.length) {
        const relation = String(entry.operator || '').toUpperCase();
        if (!['AND', 'OR'].includes(relation)) return fallback();
        const parts = conditions.map(part => describe(part, family));
        const expression = `(${parts.map(part => part.expression).join(` ${relation === 'OR' ? or : and} `)})`;
        return { filterType: 'compound', operator: relation, value: expression, displayValue: expression, expression };
      }
      if (family === 'set' && Array.isArray(entry.values)) {
        const values = entry.values;
        // Aliases of one mapping entry read the same - name each label once.
        const names = [
          ...new Set(
            values.map(value =>
              columnType === 'boolean' && value !== null
                ? String(value).toLowerCase() === 'true'
                  ? translate('aggrid.filterTag.yes', 'Yes', lng)
                  : String(value).toLowerCase() === 'false'
                    ? translate('aggrid.filterTag.no', 'No', lng)
                    : scalar(value)
                : value === null || value === ''
                  ? empty
                  : (options.valueLabel?.(column, value) ?? scalar(value))
            )
          )
        ];
        const expression = names.length ? `∈ (${names.join(', ')})` : translate('aggrid.filterTag.noValues', 'No values selected', lng);
        return { filterType: 'set', operator: 'in_list', value: values, displayValue: expression, expression };
      }
      const kind = String(entry.type || '');
      if (kind === 'blank' || kind === 'notBlank') {
        const expression =
          kind === 'blank' ? translate('aggrid.filterTag.isEmpty', 'is empty', lng) : translate('aggrid.filterTag.isNotEmpty', 'is not empty', lng);
        return { filterType: kind, operator: operators[kind], value: null, displayValue: expression, expression };
      }
      if (!['text', 'number', 'date'].includes(family)) return fallback();
      const from = family === 'date' ? entry.dateFrom : entry.filter;
      const to = family === 'date' ? entry.dateTo : entry.filterTo;
      const show = (value: unknown) => (family === 'date' ? date(value, columnType) : scalar(value));
      if (kind === 'inRange') {
        if (!present(from) || !present(to)) return fallback();
        const inclusive = options.inRangeInclusive?.(column) === true;
        const expression = `${inclusive ? '≥' : '>'} ${show(from)} ${and} ${inclusive ? '≤' : '<'} ${show(to)}`;
        return { filterType: kind, operator: 'between', value: { from, to }, valueFrom: from, valueTo: to, displayValue: expression, expression };
      }
      if (!present(from)) return fallback();
      if (comparisons[kind]) {
        const expression = `${comparisons[kind]} ${show(from)}`;
        return {
          filterType: kind,
          operator: operators[kind],
          value: from,
          expression,
          ...(kind !== 'equals' || family === 'date' ? { displayValue: expression } : {})
        };
      }
      const textOps: Record<string, string> = {
        contains: translate('aggrid.filterTag.contains', 'contains', lng),
        notContains: translate('aggrid.filterTag.notContains', 'does not contain', lng),
        startsWith: translate('aggrid.filterTag.startsWith', 'starts with', lng),
        endsWith: translate('aggrid.filterTag.endsWith', 'ends with', lng)
      };
      if (family === 'text' && textOps[kind]) {
        const expression = `${textOps[kind]} ${scalar(from)}`;
        return { filterType: kind, operator: operators[kind], value: from, displayValue: expression, expression };
      }
      return fallback();
    };
    const result = describe(raw);
    return [
      {
        column,
        columnDisplayName: columnLabel,
        type: columnType,
        value: result.value,
        valueFrom: result.valueFrom,
        valueTo: result.valueTo,
        filterType: result.filterType,
        operator: result.operator,
        ...(result.displayValue !== undefined ? { displayValue: result.displayValue } : {}),
        label: `${columnLabel}: ${result.expression}`,
        active: true,
        source: 'ag-grid' as const,
        gridModel: raw
      }
    ];
  });
}
