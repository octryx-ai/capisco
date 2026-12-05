import React from 'react';
import { MARKS } from '../../viz/theme';
import { applyFormat, tabularNums } from '../../viz/format';
import { Measure, PivotRow, aggLabel, buildPivotTable, measureAlias, rowKeyString } from './pivotModel';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';

type PivotTableViewProps = {
  table: ReturnType<typeof buildPivotTable>;
  displayRows: PivotRow[];
  shownMeasures: Measure[];
  colKeyList: string[];
  renderValue: (row: PivotRow, colKey: string, m: Measure) => React.ReactNode;
  effective: { rowFields: string[]; colFields: string[] };
  theme: VizTheme;
  t: TFunc;
  showRowTotals: boolean;
  showColumnTotals: boolean;
};

/** The pivot grid: column header rows, data rows with subtotals and the totals row and column. */
export function PivotTableView({
  table,
  displayRows,
  shownMeasures,
  colKeyList,
  renderValue,
  effective,
  theme,
  t,
  showRowTotals,
  showColumnTotals
}: PivotTableViewProps) {
  const cellStyle: React.CSSProperties = {
    padding: '4px 8px',
    borderBottom: `1px solid ${theme.grid}`,
    fontSize: '11px',
    whiteSpace: 'nowrap'
  };
  return (
    <>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontFamily: MARKS.fontFamily }}>
        <thead>
          {table.colKeys.length > 0 && (
            <tr>
              <th
                colSpan={effective.rowFields.length}
                style={{
                  ...cellStyle,
                  textAlign: 'left',
                  position: 'sticky',
                  top: 0,
                  background: theme.surface,
                  color: theme.ink.secondary,
                  fontWeight: 600
                }}
              />
              {table.colKeys.map((ck, i) => (
                <th
                  key={rowKeyString(ck)}
                  colSpan={shownMeasures.length}
                  style={{
                    ...cellStyle,
                    textAlign: 'center',
                    position: 'sticky',
                    top: 0,
                    background: theme.surface,
                    color: theme.ink.secondary,
                    fontWeight: 600,
                    borderLeft: i > 0 ? `1px solid ${theme.grid}` : undefined
                  }}
                >
                  {ck.join(' / ') || t('widget.emptyParen', { defaultValue: '(empty)' })}
                </th>
              ))}
              {showRowTotals && (
                <th
                  colSpan={shownMeasures.length}
                  style={{
                    ...cellStyle,
                    textAlign: 'center',
                    position: 'sticky',
                    top: 0,
                    background: theme.surface,
                    color: theme.ink.secondary,
                    fontWeight: 600,
                    borderLeft: `1px solid ${theme.axis}`
                  }}
                >
                  {t('widget.total', { defaultValue: 'Total' })}
                </th>
              )}
            </tr>
          )}
          <tr>
            {effective.rowFields.map(f => (
              <th
                key={f}
                style={{
                  ...cellStyle,
                  textAlign: 'left',
                  position: 'sticky',
                  top: table.colKeys.length > 0 ? 22 : 0,
                  background: theme.surface,
                  color: theme.ink.secondary,
                  fontWeight: 600
                }}
              >
                {f}
              </th>
            ))}
            {colKeyList.map((ck, ci) =>
              shownMeasures.map(m => (
                <th
                  key={`${ck}-${measureAlias(m)}`}
                  style={{
                    ...cellStyle,
                    textAlign: 'right',
                    position: 'sticky',
                    top: table.colKeys.length > 0 ? 22 : 0,
                    background: theme.surface,
                    color: theme.ink.secondary,
                    fontWeight: 600,
                    borderLeft: ci > 0 && shownMeasures.indexOf(m) === 0 ? `1px solid ${theme.grid}` : undefined
                  }}
                >
                  {m.label || `${aggLabel(m.agg)} ${m.field}`}
                </th>
              ))
            )}
            {showRowTotals &&
              shownMeasures.map(m => (
                <th
                  key={`total-${measureAlias(m)}`}
                  style={{
                    ...cellStyle,
                    textAlign: 'right',
                    position: 'sticky',
                    top: table.colKeys.length > 0 ? 22 : 0,
                    background: theme.surface,
                    color: theme.ink.secondary,
                    fontWeight: 600,
                    borderLeft: `1px solid ${theme.axis}`
                  }}
                >
                  {m.label || `${aggLabel(m.agg)} ${m.field}`}
                </th>
              ))}
          </tr>
        </thead>
        <tbody>
          {displayRows.map((row, ri) => (
            <tr key={`${rowKeyString(row.key)}-${ri}`} style={{ background: row.isGroup ? theme.plane : undefined }}>
              {row.key.map((k, i) => (
                <td
                  key={i}
                  style={{
                    ...cellStyle,
                    textAlign: 'left',
                    color: theme.ink.primary,
                    fontWeight: row.isGroup ? 600 : 400,
                    paddingLeft: 8 + i * 10
                  }}
                >
                  {k || t('widget.emptyParen', { defaultValue: '(empty)' })}
                </td>
              ))}
              {colKeyList.map((ck, ci) =>
                shownMeasures.map(m => (
                  <td
                    key={`${ck}-${measureAlias(m)}`}
                    style={{
                      ...cellStyle,
                      textAlign: 'right',
                      color: theme.ink.primary,
                      borderLeft: ci > 0 && shownMeasures.indexOf(m) === 0 ? `1px solid ${theme.grid}` : undefined
                    }}
                  >
                    {renderValue(row, ck, m)}
                  </td>
                ))
              )}
              {showRowTotals &&
                shownMeasures.map(m => (
                  <td
                    key={`rt-${measureAlias(m)}`}
                    style={{
                      ...cellStyle,
                      textAlign: 'right',
                      color: theme.ink.primary,
                      fontWeight: 600,
                      borderLeft: `1px solid ${theme.axis}`,
                      ...tabularNums
                    }}
                  >
                    {row.total.values[measureAlias(m)] === null ? '-' : applyFormat(row.total.values[measureAlias(m)], m.format || 'decimal')}
                  </td>
                ))}
            </tr>
          ))}
        </tbody>
        {showColumnTotals && table.rows.length > 0 && (
          <tfoot>
            <tr>
              <td
                colSpan={effective.rowFields.length}
                style={{
                  ...cellStyle,
                  textAlign: 'left',
                  fontWeight: 600,
                  color: theme.ink.primary,
                  borderTop: `1px solid ${theme.axis}`,
                  position: 'sticky',
                  bottom: 0,
                  background: theme.surface
                }}
              >
                {t('widget.total', { defaultValue: 'Total' })}
              </td>
              {colKeyList.map((ck, ci) =>
                shownMeasures.map(m => (
                  <td
                    key={`ct-${ck}-${measureAlias(m)}`}
                    style={{
                      ...cellStyle,
                      textAlign: 'right',
                      fontWeight: 600,
                      color: theme.ink.primary,
                      borderTop: `1px solid ${theme.axis}`,
                      borderLeft: ci > 0 && shownMeasures.indexOf(m) === 0 ? `1px solid ${theme.grid}` : undefined,
                      position: 'sticky',
                      bottom: 0,
                      background: theme.surface,
                      ...tabularNums
                    }}
                  >
                    {table.colKeys.length === 0
                      ? table.grandTotal.values[measureAlias(m)] === null
                        ? '-'
                        : applyFormat(table.grandTotal.values[measureAlias(m)], m.format || 'decimal')
                      : table.columnTotals[ck]?.values[measureAlias(m)] === null || table.columnTotals[ck] === undefined
                        ? '-'
                        : applyFormat(table.columnTotals[ck].values[measureAlias(m)], m.format || 'decimal')}
                  </td>
                ))
              )}
              {showRowTotals &&
                shownMeasures.map(m => (
                  <td
                    key={`gt-${measureAlias(m)}`}
                    style={{
                      ...cellStyle,
                      textAlign: 'right',
                      fontWeight: 700,
                      color: theme.ink.primary,
                      borderTop: `1px solid ${theme.axis}`,
                      borderLeft: `1px solid ${theme.axis}`,
                      position: 'sticky',
                      bottom: 0,
                      background: theme.surface,
                      ...tabularNums
                    }}
                  >
                    {table.grandTotal.values[measureAlias(m)] === null ? '-' : applyFormat(table.grandTotal.values[measureAlias(m)], m.format || 'decimal')}
                  </td>
                ))}
            </tr>
          </tfoot>
        )}
      </table>
    </>
  );
}
