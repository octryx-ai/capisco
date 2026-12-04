/**
 * Column description of a chart page query (chart spec "answer"): which answer column is the x, a split, a
 * metric, a comparison - plus its label and format. Plain SQL queries have none; then every helper here
 * answers "not known" and the widget uses its configured fields only.
 */

export interface ColumnMeta {
  name: string;
  role?: string;
  type?: string;
  grain?: string;
  label?: string;
  format?: string;
  metric?: string;
  offset?: string;
  output?: string;
}

/** The column list of a page query handle (kind chart: handle.chart.columns). */
export const columnsOf = (handle: unknown): ColumnMeta[] => {
  const h = handle as { chart?: { columns?: unknown }; columns?: unknown } | null | undefined;
  const cols = h?.chart?.columns ?? h?.columns;
  return Array.isArray(cols) ? cols.filter((c): c is ColumnMeta => !!c && typeof (c as ColumnMeta).name === 'string') : [];
};

export const byRole = (columns: ColumnMeta[], role: string): ColumnMeta[] => columns.filter(c => c.role === role);

/**
 * The configured field, else the answer column of that role at that position
 * (x 0, group 0..2, metric 0..), else the fallback (sample column in the editor).
 */
export const fieldOr = (configured: unknown, columns: ColumnMeta[], role: string, index: number, fallback = ''): string => {
  const text = typeof configured === 'string' ? configured.trim() : '';
  if (text) return text;
  return byRole(columns, role)[index]?.name || fallback;
};

/** Label of an answer column: the configured title, else the column label, else ''. */
export const labelOf = (columns: ColumnMeta[], name: string): string =>
  columns.find(c => c.name === name)?.label || '';

/** Format of an answer column: the configured format wins, else the column's format hint. */
export const formatOf = (columns: ColumnMeta[], name: string, configured?: unknown): string => {
  const text = typeof configured === 'string' ? configured.trim() : '';
  return text || columns.find(c => c.name === name)?.format || '';
};

/** The level columns of a hierarchy answer: x first, then the splits in order. */
export const hierarchyColumns = (columns: ColumnMeta[]): string[] =>
  [...byRole(columns, 'x'), ...byRole(columns, 'group')].map(c => c.name);

/** Comma list -> trimmed non-empty names. */
export const listOf = (raw: unknown): string[] =>
  (typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.join(',') : '')
    .split(',').map(s => s.trim()).filter(Boolean);
