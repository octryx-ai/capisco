import React from 'react';
import { MARKS, VizTheme, tabularNums, toNumber, tooltipStyle } from '../../viz';
import type { TooltipSort } from './chartOptions';

/**
 * The rich tooltip (tooltipSort / tooltipTotal): one row per series with its colour mark, name and
 * formatted value, optionally sorted by value and with the total of the point underneath. Bands show "low –
 * high".
 */
export interface TooltipRow {
  key: string;
  name: string;
  color: string;
  value: unknown;
  /** dashed mark (threshold, comparison series) */
  dash?: boolean;
  /** not counted in the total (band, threshold, right-axis series) */
  noTotal?: boolean;
}

export const tooltipRows = (
  payload: any[] | undefined,
  o: {
    describe: (dataKey: string, entry: any) => { name: string; color: string; dash?: boolean; noTotal?: boolean } | null;
    sort: TooltipSort;
  }
): TooltipRow[] => {
  const rows: TooltipRow[] = [];
  (payload || []).forEach(p => {
    const key = typeof p?.dataKey === 'string' ? p.dataKey : String(p?.name ?? '');
    const d = o.describe(key, p);
    if (!d) return;
    if (p?.value === null || p?.value === undefined) return;
    rows.push({ key, name: d.name, color: d.color, value: p.value, dash: d.dash, noTotal: d.noTotal });
  });
  if (o.sort !== 'none') {
    const num = (r: TooltipRow) => (Array.isArray(r.value) ? toNumber(r.value[1]) : toNumber(r.value)) ?? -Infinity;
    rows.sort((a, b) => (o.sort === 'desc' ? num(b) - num(a) : num(a) - num(b)));
  }
  return rows;
};

export const tooltipTotal = (rows: TooltipRow[]): number | null => {
  const counted = rows
    .filter(r => !r.noTotal && !Array.isArray(r.value))
    .map(r => toNumber(r.value))
    .filter((n): n is number => n !== null);
  return counted.length ? counted.reduce((s, n) => s + n, 0) : null;
};

interface Props {
  theme: VizTheme;
  active?: boolean;
  payload?: any[];
  label?: any;
  sort: TooltipSort;
  showTotal: boolean;
  totalLabel: string;
  labelText: (label: any) => string;
  describe: (dataKey: string, entry: any) => { name: string; color: string; dash?: boolean; noTotal?: boolean } | null;
  formatValue: (key: string, value: unknown) => string;
  formatTotal: (value: number) => string;
}

export const RichTooltip: React.FC<Props> = ({ theme, active, payload, label, sort, showTotal, totalLabel, labelText, describe, formatValue, formatTotal }) => {
  if (!active || !payload || payload.length === 0) return null;
  const rows = tooltipRows(payload, { describe, sort });
  if (rows.length === 0) return null;
  const total = showTotal ? tooltipTotal(rows) : null;
  return (
    <div style={{ ...tooltipStyle(theme), minWidth: 140 }} role="status">
      <div style={{ color: theme.ink.secondary, fontSize: '11px', marginBottom: 4 }}>{labelText(label)}</div>
      <table style={{ borderCollapse: 'collapse', fontSize: '11px', fontFamily: MARKS.fontFamily }}>
        <tbody>
          {rows.map(r => (
            <tr key={r.key}>
              <td style={{ padding: '1px 6px 1px 0', verticalAlign: 'middle' }}>
                <svg width={14} height={8} aria-hidden="true">
                  <line x1={0} y1={4} x2={14} y2={4} stroke={r.color} strokeWidth={3} strokeDasharray={r.dash ? '3 2' : undefined} />
                </svg>
              </td>
              <td style={{ padding: '1px 10px 1px 0', color: theme.ink.primary }}>{r.name}</td>
              <td style={{ padding: '1px 0', textAlign: 'right', color: theme.ink.primary, ...tabularNums }}>{formatValue(r.key, r.value)}</td>
            </tr>
          ))}
          {total !== null && (
            <tr>
              <td />
              <td style={{ padding: '3px 10px 1px 0', color: theme.ink.secondary, fontWeight: 600, borderTop: `1px solid ${theme.grid}` }}>{totalLabel}</td>
              <td
                style={{
                  padding: '3px 0 1px',
                  textAlign: 'right',
                  color: theme.ink.primary,
                  fontWeight: 600,
                  borderTop: `1px solid ${theme.grid}`,
                  ...tabularNums
                }}
              >
                {formatTotal(total)}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
