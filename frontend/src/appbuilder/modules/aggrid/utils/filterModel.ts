import { quotedColumn, type Part } from './sqlFilter/sqlFilterFragments';
import { dayCondition, timeCondition } from './sqlFilter/dateCondition';
import { textCondition } from './sqlFilter/textCondition';
import { numberCondition } from './sqlFilter/numberCondition';
import { setCondition } from './sqlFilter/setCondition';


/** Returns the tile's ColumnType (`getColumnType`) for a field. */
export type ColumnType = (field: string) => string;

export interface FilterTranslation {
  /** The condition WITHOUT `WHERE`, fully bracketed. Empty means there is nothing to filter. */
  sql: string;
  /** Values for the `?` in {@link sql}, in exactly this order. */
  parameter: unknown[];
  /** Columns that are filtered server-side. */
  translated: string[];
  /**
   * Columns whose filter could NOT be translated. A non-empty list means the
   * server's result would be wider than the user's filter.
   */
  unresolved: string[];
}


const singleCondition = (
  field: string,
  quotedField: string,
  entry: any,
  typeOf: ColumnType
): Part | null => {
  const kind = String(entry?.type ?? '');
  if (!kind) return null;

  switch (String(entry?.filterType ?? 'text')) {
    case 'text':
      return textCondition(quotedField, kind, entry.filter);
    case 'number':
      return numberCondition(quotedField, kind, entry.filter, entry.filterTo);
    case 'date': {
      // Day precision or to the second? The ColumnType decides, because in
      // useTableColumns it also decides the comparator.
      const kindName = String(typeOf(field) || '').toLowerCase();
      const precise = kindName === 'datetime' || kindName === 'timestamp';
      return precise
        ? timeCondition(quotedField, kind, entry.dateFrom, entry.dateTo)
        : dayCondition(quotedField, kind, entry.dateFrom, entry.dateTo);
    }
    default:
      return null;
  }
};

/**
 * The condition for ONE column, simple or combined. Combined means several conditions joined by AND/OR, as
 * this tile's filter dialog allows (`maxNumConditions: 5`).
 */
const columnCondition = (field: string, entry: any, typeOf: ColumnType): Part | null => {
  const quotedField = quotedColumn(field);
  if (!quotedField || !entry || typeof entry !== 'object') return null;

  const rawParts: any[] = Array.isArray(entry.conditions)
    ? entry.conditions
    : [entry.condition1, entry.condition2].filter(Boolean);

  if (entry.operator && rawParts.length > 0) {
    const combinator = String(entry.operator).toUpperCase() === 'OR' ? 'OR' : 'AND';
    const parts: Part[] = [];
    for (const part of rawParts) {
      const translated = singleCondition(field, quotedField, part, typeOf);
      // A sub-condition that cannot be translated makes the whole column
      // unresolved: with AND a restriction would be missing, with OR the
      // result would be too small. Both would be silently wrong.
      if (!translated) return null;
      parts.push(translated);
    }
    if (parts.length === 0) return null;
    return {
      sql: `(${parts.map(t => t.sql).join(` ${combinator} `)})`,
      parameter: parts.flatMap(t => t.parameter)
    };
  }

  if (String(entry.filterType ?? '') === 'set') {
    return setCondition(quotedField, entry.values);
  }

  return singleCondition(field, quotedField, entry, typeOf);
};

/** Translate the whole filter model. Columns without a translatable condition end up in `unresolved`. */
export const toSqlFilter = (
  gridFilterModel: Record<string, any> | null | undefined,
  typeOf: ColumnType = () => 'string'
): FilterTranslation => {
  const translated: string[] = [];
  const unresolved: string[] = [];
  const parts: string[] = [];
  const parameter: unknown[] = [];

  // Fixed order: the condition becomes part of the query's cache key, and a
  // condition ordered differently on each call would count as a "new query"
  // on every load.
  for (const field of Object.keys(gridFilterModel ?? {}).sort()) {
    const entry = (gridFilterModel as Record<string, any>)[field];
    if (!entry) continue;
    const condition = columnCondition(field, entry, typeOf);
    if (!condition) {
      unresolved.push(field);
      continue;
    }
    translated.push(field);
    parts.push(condition.sql);
    parameter.push(...condition.parameter);
  }

  return {
    sql: parts.length === 0 ? '' : parts.map(t => `(${t})`).join(' AND '),
    parameter,
    translated,
    unresolved
  };
};

export { toOrderBy } from './sortOrderSql';
export type { SortNulls, SortStep, SortTranslation } from './sortOrderSql';
