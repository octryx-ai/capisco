import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Series } from './TimeSeriesChart';
import { statsOf } from './seriesModel';
import { formatValue, type Unit } from './timeScale';

interface Props {
  series: Series[];
  hidden: Set<string>;
  onClick: (key: string, toggle: boolean) => void;
  mode: 'list' | 'table';
  unit: Unit;
  decimals?: number;
}

/** The series of a chart: a row of names or a table with min, mean, max and last; a click shows only that series. */
export const SeriesLegend: React.FC<Props> = ({ series, hidden, onClick, mode, unit, decimals }) => {
  const { t } = useTranslation();
  const hint = t('widget.timeseries.legendHint', { defaultValue: 'Click: only this series (again: all). Ctrl or Cmd click: show or hide.' });
  const name = (s: Series) => (
    <button type="button" className={`apb-tel-legend-name${hidden.has(s.key) ? ' is-off' : ''}`} title={hint}
      aria-pressed={!hidden.has(s.key)} onClick={(e) => onClick(s.key, e.metaKey || e.ctrlKey)}>
      <i style={{ background: s.color }} />{s.label}
    </button>
  );
  if (mode === 'list') return <div className="apb-tel-legend-list">{series.map((s) => <React.Fragment key={s.key}>{name(s)}</React.Fragment>)}</div>;
  const cols = [
    ['min', t('widget.timeseries.min', { defaultValue: 'Min' })],
    ['avg', t('widget.timeseries.avg', { defaultValue: 'Mean' })],
    ['max', t('widget.timeseries.max', { defaultValue: 'Max' })],
    ['last', t('widget.timeseries.last', { defaultValue: 'Last' })]
  ] as const;
  return (
    <div className="apb-tel-legend-table">
      <table>
        <thead><tr><th />{cols.map(([k, label]) => <th key={k} className="num">{label}</th>)}</tr></thead>
        <tbody>
          {series.map((s) => {
            const st = statsOf(s.points);
            return (
              <tr key={s.key}>
                <td>{name(s)}</td>
                {cols.map(([k]) => <td key={k} className="num">{st ? formatValue(st[k], unit, decimals) : '–'}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
