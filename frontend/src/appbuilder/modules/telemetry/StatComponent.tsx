import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { useVizTheme } from '../../viz';
import { useWidth } from './TimeSeriesChart';
import { parseThresholds, statsOf, toneOf, type Reduce } from './seriesModel';
import { formatValue, type Unit } from './timeScale';
import { useSeriesData } from './useSeriesData';
import { useTimeWindow } from './useTimeWindow';
import { viewLarge } from './PanelHead';
import './telemetry.css';

/** Per bucket: the sum of a field over all series, or for "a/b" the share of two sums in percent. */
export const statPoints = (rows: Record<string, any>[], timeField: string, valueField: string) => {
  const [num, den] = valueField.split('/').map((s) => s.trim());
  const sums = new Map<number, [number, number]>();
  rows.forEach((r) => {
    const t = Date.parse(String(r[timeField]));
    if (!Number.isFinite(t)) return;
    const cur = sums.get(t) || [0, 0];
    cur[0] += Number(r[num]) || 0;
    cur[1] += den ? Number(r[den]) || 0 : 0;
    sums.set(t, cur);
  });
  const points = new Map<number, number>();
  [...sums.entries()].sort(([a], [b]) => a - b).forEach(([t, [a, b]]) => {
    if (!den) points.set(t, a);
    else if (b > 0) points.set(t, (100 * a) / b);
  });
  const totals = [...sums.values()].reduce((acc, [a, b]) => [acc[0] + a, acc[1] + b], [0, 0]);
  return { points, ratio: den ? (totals[1] > 0 ? (100 * totals[0]) / totals[1] : null) : null, isRatio: !!den };
};

/** The points with a zero in every empty bucket of the window. */
export const zeroFilled = (points: Map<number, number>, win: { from: number; to: number }, stepMs: number): [number, number][] => {
  if (!points.size || stepMs <= 0) return [...points.entries()];
  const first = Math.min(...points.keys());
  const start = first - Math.floor((first - win.from) / stepMs) * stepMs;
  const out: [number, number][] = [];
  for (let t = start; t < win.to && out.length < 3000; t += stepMs) out.push([t, points.get(t) ?? 0]);
  return out;
};

/** One number of a telemetry query over the page's time range, with its trend as a sparkline and a threshold colour. */
export const StatComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const theme = useVizTheme();
  const tw = useTimeWindow(String(p.defaultRange || '-1h'));
  const [box, width] = useWidth();
  const data = useSeriesData(p.queryName, tw, Math.max(width, 300));
  const valueField = String(p.valueField || 'value');
  const reduce = String(p.reduce || 'avg') as Reduce;
  const { points, ratio, isRatio } = useMemo(() => statPoints(data.rows, String(p.timeField || 'time'), valueField), [data.rows, p.timeField, valueField]);
  const st = statsOf(points);
  const reduced = isRatio && reduce !== 'last' && reduce !== 'max' && reduce !== 'min' ? ratio : st ? st[reduce] : null;
  // a total over a range without rows is zero, not unknown
  const value = reduced === null && reduce === 'sum' && !data.loading && !data.error ? 0 : reduced;
  const unit = String(p.unit || (isRatio ? 'percent' : 'short')) as Unit;
  const tone = toneOf(value, parseThresholds(p.thresholds));
  const color = tone === 'critical' ? theme.status.critical : tone === 'warning' ? theme.status.warning : theme.categorical[0];
  const title = component.content ? resolveI18n(String(component.content)) : '';

  if (!data.ready) {
    return editMode ? <p className="apb-tel-status" style={{ padding: 8 }}>{t('widget.telemetrystat.choose', { defaultValue: 'Choose a page query of a telemetry provider.' })}</p> : null;
  }
  // counts: a bucket without rows had none, so the trend drops to zero there instead of bridging the gap
  const ordered = reduce === 'sum' ? zeroFilled(points, data.win, data.stepMs) : [...points.entries()];
  const max = Math.max(1e-9, ...ordered.map(([, v]) => v)), min = Math.min(0, ...ordered.map(([, v]) => v));
  const h = 40, w = Math.max(60, width);
  const span = Math.max(1, data.win.to - data.win.from);
  const line = ordered.map(([tm, v], i) => `${i ? 'L' : 'M'}${(((tm - data.win.from) / span) * w).toFixed(1)},${(h - ((v - min) / (max - min)) * (h - 4) - 2).toFixed(1)}`).join('');
  const area = ordered.length ? `${line}L${(((ordered[ordered.length - 1][0] - data.win.from) / span) * w).toFixed(1)},${h}L${(((ordered[0][0] - data.win.from) / span) * w).toFixed(1)},${h}Z` : '';
  return (
    <section className={`apb-tel-panel apb-tel-stat is-${tone}`} aria-label={title}>
      <div className="apb-tel-stat-head">
        <span>{title}</span>
        <button type="button" className="apb-tel-icon is-quiet" onClick={(e) => viewLarge(e.currentTarget)}
          aria-label={t('widget.telemetry.viewLarge', { defaultValue: 'View large' })}>⤢</button>
      </div>
      <div className="apb-tel-stat-value" style={{ color: tone === 'ok' ? undefined : color }} aria-live="polite">
        {data.error ? '–' : formatValue(value, unit, p.decimals === '' || p.decimals === undefined ? undefined : Number(p.decimals))}
      </div>
      {p.caption && <div className="apb-tel-stat-caption">{resolveI18n(String(p.caption))}</div>}
      <div ref={box} className="apb-tel-stat-spark">
        <svg width={w} height={h} aria-hidden>
          <path d={area} fill={color} fillOpacity={0.14} />
          <path d={line} fill="none" stroke={color} strokeWidth={1.5} />
        </svg>
      </div>
      {data.error && <div className="apb-tel-error" role="alert">{data.error}</div>}
    </section>
  );
};
