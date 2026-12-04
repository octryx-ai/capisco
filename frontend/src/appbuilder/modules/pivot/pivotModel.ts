/**
 * Pivot: SQL generation and assembly of the cross table. Aggregation happens in the DATABASE (GROUP BY),
 * not in the browser - which is what makes the pivot table work on millions of rows.
 */

import { wrapSql, appendToSql } from '../../utils/sqlWrap';
import { translate } from '../../utils/translate';
import { uiLocale } from '../../../utils/intlLocale';

export type AggFn = 'sum' | 'avg' | 'count' | 'count_distinct' | 'min' | 'max';

export const AGG_FNS: AggFn[] = ['sum', 'avg', 'count', 'count_distinct', 'min', 'max'];

/**
 * The aggregate name the user reads. A function rather than a constant record: a record is built once at
 * import and would keep whatever language loaded first.
 */
export const aggLabel = (agg: AggFn): string => ({
  sum: translate('widget.sum', 'Sum'),
  avg: translate('widget.mean', 'Mean'),
  count: translate('widget.count', 'Count'),
  count_distinct: translate('widget.countDistinct', 'Distinct count'),
  min: translate('widget.min', 'Minimum'),
  max: translate('widget.max', 'Maximum')
}[agg]);

export interface Measure {
  field: string;
  agg: AggFn;
  label?: string;
  format?: string;
}

export interface PivotConfig {
  rows: string[];
  cols: string[];
  measures: Measure[];
  /** Source: the SQL that serves as the sub-query. */
  sourceSql: string;
  limit?: number;
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const isValidIdentifier = (name: string): boolean => IDENT.test(String(name || '').trim());

const quote = (name: string): string => {
  const clean = String(name).trim();
  if (!isValidIdentifier(clean)) {
    throw new Error(translate('pivot.invalidFieldName', 'Invalid field name: {{name}}', { name: clean }));
  }
  return `"${clean}"`;
};

/** Alias of a measure in the result set, e.g. amount_sum. */
export const measureAlias = (m: Measure): string => `${m.field}__${m.agg}`;

const aggExpression = (m: Measure): string => {
  const col = quote(m.field);
  switch (m.agg) {
    case 'sum': return `SUM(${col})`;
    case 'avg': return `AVG(${col})`;
    case 'count': return `COUNT(${col})`;
    case 'count_distinct': return `COUNT(DISTINCT ${col})`;
    case 'min': return `MIN(${col})`;
    case 'max': return `MAX(${col})`;
    default: throw new Error(translate('pivot.unknownAggregate', 'Unknown aggregate: {{agg}}', { agg: (m as any).agg }));
  }
};

/**
 * Generates the aggregation SQL. The source is embedded as a sub-query so that
 * the existing (named) query can be reused unchanged.
 */
export const buildPivotSql = (config: PivotConfig): string => {
  const dims = [...config.rows, ...config.cols].filter(Boolean);
  if (config.measures.length === 0) {
    throw new Error(translate('pivot.metricRequired', 'At least one metric is required'));
  }
  const source = String(config.sourceSql || '').trim().replace(/;\s*$/, '');
  if (!source) {
    throw new Error(translate('pivot.noDataSource', 'No data source configured'));
  }

  const dimList = dims.map(quote);
  const measureList = config.measures.map((m) => `${aggExpression(m)} AS "${measureAlias(m)}"`);
  const select = [...dimList, ...measureList].join(', ');

  // The clauses are joined with spaces: they are built HERE and contain no
  // comments. A line break is only needed at the boundary to the foreign
  // query, and wrapSql/appendToSql adds that.
  const groupBy = dimList.length > 0 ? `GROUP BY ${dimList.join(', ')}` : '';
  const orderBy = dimList.length > 0 ? `ORDER BY ${dimList.join(', ')}` : '';
  const limit = config.limit && config.limit > 0 ? `LIMIT ${Math.floor(config.limit)}` : '';

  // The source is a FOREIGN query and may end with a line comment. Without the
  // line break that comment swallows the closing bracket and everything after
  // it - Postgres would see an open bracket and fail with "syntax error at end
  // of input".
  return appendToSql(
    wrapSql(source, 'pivot_base', select),
    [groupBy, orderBy, limit].filter(Boolean).join(' ')
  );
};

// ------------------------------------------------------------------ Cross table

export interface PivotCell {
  values: Record<string, number | null>;
  /**
   * Number of values that went into an average. Only relevant for agg=avg:
   * averages must not be added, so when condensing over groups the average of
   * the group values is taken (a documented approximation, not a weighted
   * overall average).
   */
  counts?: Record<string, number>;
}

export interface PivotRow {
  /** Values of the row dimensions, in the configured order. */
  key: string[];
  /** Display depth for indented groups (0 = top level). */
  depth: number;
  /** true when it is a group's subtotal. */
  isGroup: boolean;
  cells: Record<string, PivotCell>;
  total: PivotCell;
}

export interface PivotTable {
  colKeys: string[][];
  colLabels: string[];
  rows: PivotRow[];
  columnTotals: Record<string, PivotCell>;
  grandTotal: PivotCell;
  measures: Measure[];
}

const joinKey = (parts: any[]): string => parts.map((p) => (p === null || p === undefined ? '' : String(p))).join('  ');

const emptyCell = (measures: Measure[]): PivotCell => ({
  values: measures.reduce((acc, m) => {
    acc[measureAlias(m)] = null;
    return acc;
  }, {} as Record<string, number | null>),
  counts: measures.reduce((acc, m) => {
    acc[measureAlias(m)] = 0;
    return acc;
  }, {} as Record<string, number>)
});

/**
 * Condense a value into a cell.
 *  - min/max:  compare
 *  - avg:      average of the contributing values (do NOT add averages)
 *  - otherwise: add
 */
export const mergeValue = (target: PivotCell, m: Measure, num: number) => {
  const alias = measureAlias(m);
  const current = target.values[alias];
  if (!target.counts) target.counts = {};
  const seen = target.counts[alias] ?? 0;

  if (m.agg === 'min') {
    target.values[alias] = current === null ? num : Math.min(current, num);
  } else if (m.agg === 'max') {
    target.values[alias] = current === null ? num : Math.max(current, num);
  } else if (m.agg === 'avg') {
    // running mean
    target.values[alias] = current === null ? num : (current * seen + num) / (seen + 1);
  } else {
    target.values[alias] = (current ?? 0) + num;
  }
  target.counts[alias] = seen + 1;
};

const addInto = (target: PivotCell, source: Record<string, any>, measures: Measure[]) => {
  measures.forEach((m) => {
    const alias = measureAlias(m);
    const raw = source[alias];
    const num = raw === null || raw === undefined || raw === '' ? null : Number(raw);
    if (num === null || Number.isNaN(num)) return;
    mergeValue(target, m, num);
  });
};

/**
 * Pivots the aggregated result set into a cross table. Row dimensions form (optionally multi-level) groups,
 * column dimensions the column headers.
 */
export const buildPivotTable = (
  rowsData: any[],
  config: { rows: string[]; cols: string[]; measures: Measure[]; showSubtotals?: boolean }
): PivotTable => {
  const { rows: rowFields, cols: colFields, measures } = config;

  const colKeyMap = new Map<string, string[]>();
  const rowKeyMap = new Map<string, string[]>();

  (rowsData || []).forEach((r) => {
    const colKey = colFields.map((f) => r[f]);
    const rowKey = rowFields.map((f) => r[f]);
    if (colFields.length > 0) colKeyMap.set(joinKey(colKey), colKey.map((v) => String(v ?? '')));
    rowKeyMap.set(joinKey(rowKey), rowKey.map((v) => String(v ?? '')));
  });

  const colKeys = Array.from(colKeyMap.values()).sort((a, b) => joinKey(a).localeCompare(joinKey(b), uiLocale()));
  const rowKeys = Array.from(rowKeyMap.values()).sort((a, b) => joinKey(a).localeCompare(joinKey(b), uiLocale()));

  // Data access by row/column key
  const index = new Map<string, Record<string, any>>();
  (rowsData || []).forEach((r) => {
    const key = joinKey([...rowFields.map((f) => r[f]), ...colFields.map((f) => r[f])]);
    index.set(key, r);
  });

  const columnTotals: Record<string, PivotCell> = {};
  colKeys.forEach((ck) => { columnTotals[joinKey(ck)] = emptyCell(measures); });
  const grandTotal = emptyCell(measures);

  const dataRows: PivotRow[] = rowKeys.map((rk) => {
    const cells: Record<string, PivotCell> = {};
    const total = emptyCell(measures);

    if (colKeys.length === 0) {
      const source = index.get(joinKey(rk));
      const cell = emptyCell(measures);
      if (source) addInto(cell, source, measures);
      cells[''] = cell;
      addInto(total, source || {}, measures);
      addInto(grandTotal, source || {}, measures);
    } else {
      colKeys.forEach((ck) => {
        const source = index.get(joinKey([...rk, ...ck]));
        const cell = emptyCell(measures);
        if (source) {
          addInto(cell, source, measures);
          addInto(total, source, measures);
          addInto(columnTotals[joinKey(ck)], source, measures);
          addInto(grandTotal, source, measures);
        }
        cells[joinKey(ck)] = cell;
      });
    }

    return { key: rk, depth: Math.max(0, rowFields.length - 1), isGroup: false, cells, total };
  });

  return {
    colKeys,
    colLabels: colKeys.map((ck) => ck.join(' / ')),
    rows: dataRows,
    columnTotals,
    grandTotal,
    measures
  };
};

/** Key of a row, for React lists and grouping. */
export const rowKeyString = (key: string[]): string => joinKey(key);

/**
 * Groups rows by the first n-1 row dimensions and returns the order including
 * subtotals. Without multi-level rows everything stays flat.
 */
export const withSubtotals = (table: PivotTable, rowFields: string[]): PivotRow[] => {
  if (rowFields.length < 2) return table.rows;

  const out: PivotRow[] = [];
  let currentGroup: string | null = null;
  let groupRows: PivotRow[] = [];

  const flushGroup = () => {
    if (!currentGroup || groupRows.length === 0) return;
    const subtotal: PivotRow = {
      key: [...groupRows[0].key.slice(0, rowFields.length - 1), translate('widget.pivot.subtotal', 'Subtotal')],
      depth: 0,
      isGroup: true,
      cells: {},
      total: emptyCell(table.measures)
    };
    const colKeysList = table.colKeys.length > 0 ? table.colKeys.map((ck) => joinKey(ck)) : [''];
    colKeysList.forEach((ck) => { subtotal.cells[ck] = emptyCell(table.measures); });

    groupRows.forEach((r) => {
      colKeysList.forEach((ck) => {
        const src = r.cells[ck];
        if (!src) return;
        table.measures.forEach((m) => {
          const v = src.values[measureAlias(m)];
          if (v === null) return;
          mergeValue(subtotal.cells[ck], m, v);
        });
      });
      table.measures.forEach((m) => {
        const v = r.total.values[measureAlias(m)];
        if (v === null) return;
        mergeValue(subtotal.total, m, v);
      });
    });

    out.push(subtotal);
    groupRows = [];
  };

  table.rows.forEach((r) => {
    const groupKey = joinKey(r.key.slice(0, rowFields.length - 1));
    if (groupKey !== currentGroup) {
      flushGroup();
      currentGroup = groupKey;
    }
    out.push(r);
    groupRows.push(r);
  });
  flushGroup();

  return out;
};

/** CSV of the cross table - semicolon separator, so that Excel opens it directly. */
export const pivotToCsv = (table: PivotTable, rowFields: string[], rows: PivotRow[]): string => {
  const head = [
    ...rowFields,
    ...(table.colKeys.length > 0
      ? table.colKeys.flatMap((ck) => table.measures.map((m) => `${ck.join(' / ')} ${m.label || aggLabel(m.agg)}`))
      : table.measures.map((m) => m.label || aggLabel(m.agg))),
    ...table.measures.map((m) => `${translate('widget.total', 'Total')} ${m.label || aggLabel(m.agg)}`)
  ];

  const esc = (v: any) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  const body = rows.map((r) => {
    const cellValues = table.colKeys.length > 0
      ? table.colKeys.flatMap((ck) => table.measures.map((m) => r.cells[joinKey(ck)]?.values[measureAlias(m)] ?? ''))
      : table.measures.map((m) => r.cells['']?.values[measureAlias(m)] ?? '');
    return [...r.key, ...cellValues, ...table.measures.map((m) => r.total.values[measureAlias(m)] ?? '')].map(esc).join(';');
  });

  return [head.map(esc).join(';'), ...body].join('\n');
};
