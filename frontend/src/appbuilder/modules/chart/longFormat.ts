import { toNumber } from '../../viz';

/**
 * Converts long ("tidy") GROUP BY rows, one per point and series, into the wide rows Recharts needs, one per point with
 * a column per series. Series keep the order of first appearance so colours stay stable; extraFields travel along per
 * series (e.g. band edges).
 */
export const pivotLongFormat = (
  rows: Record<string, any>[],
  xField: string,
  seriesField: string,
  valueField: string,
  extraFields: string[] = []
): { data: Record<string, any>[]; series: string[] } => {
  if (!seriesField || !valueField || rows.length === 0) {
    return { data: rows, series: [] };
  }
  const xKey = xField || Object.keys(rows[0])[0];
  const byX = new Map<string, Record<string, any>>();
  const series: string[] = [];

  rows.forEach(row => {
    const name = String(row[seriesField] ?? '');
    if (name && !series.includes(name)) series.push(name);
    const xValue = row[xKey];
    const key = String(xValue ?? '');
    if (!byX.has(key)) byX.set(key, { [xKey]: xValue });
    if (name) byX.get(key)![name] = toNumber(row[valueField]);
    if (name) extraFields.forEach(f => {
      if (row[f] !== undefined) byX.get(key)![`${name}\u001f${f}`] = toNumber(row[f]);
    });
  });

  return { data: Array.from(byX.values()), series };
};

/**
 * Rows with the same x value as one point, their numeric fields summed (mergeSameX): a query that has to keep one row
 * per tenant (tenant scope) still draws one bar per day.
 */
export const mergeSameX = (rows: Record<string, any>[], xField: string, fields: string[]): Record<string, any>[] => {
  if (!xField || rows.length === 0) return rows;
  const byX = new Map<string, Record<string, any>>();
  rows.forEach(row => {
    const key = String(row[xField] ?? '');
    const seen = byX.get(key);
    if (!seen) { byX.set(key, { ...row }); return; }
    fields.forEach(f => {
      const a = toNumber(seen[f]); const b = toNumber(row[f]);
      seen[f] = a === null && b === null ? null : (a ?? 0) + (b ?? 0);
    });
  });
  return Array.from(byX.values());
};
