import { quotedColumn } from './sqlFilter/sqlFilterFragments';

export type SortNulls = 'grid' | 'database' | 'first' | 'last';

export interface SortStep {
  column: string;
  direction: 'asc' | 'desc';
}

export interface SortTranslation {
  /** The clause WITHOUT `ORDER BY`. Empty means: do not sort. */
  sql: string;
  /** Columns whose sorting could not be translated. */
  unresolved: string[];
}

/**
 * Sorting into SQL; the default `NULLS FIRST` on ascending reproduces AG Grid's `_defaultComparator`.
 * Postgres puts NULLs last on ASC, so without it a tile visibly jumped when switched to server mode.
 */
export const toOrderBy = (steps: SortStep[], nullsByColumn: Record<string, unknown> = {}): SortTranslation => {
  const unresolved: string[] = [];
  const parts: string[] = [];
  for (const step of steps) {
    const quotedField = quotedColumn(step.column);
    if (!quotedField) {
      unresolved.push(step.column);
      continue;
    }
    const configured = nullsByColumn[step.column];
    const policy = configured === 'database' || configured === 'first' || configured === 'last' ? configured : 'grid';
    const direction = step.direction === 'desc' ? 'DESC' : 'ASC';
    const suffix = policy === 'database' ? '' : ` NULLS ${policy === 'first' || policy === 'grid' && direction === 'ASC' ? 'FIRST' : 'LAST'}`;
    parts.push(`${quotedField} ${direction}${suffix}`);
  }
  return { sql: parts.join(', '), unresolved };
};
