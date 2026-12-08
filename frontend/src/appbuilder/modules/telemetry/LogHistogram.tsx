import React, { useMemo } from 'react';
import { useVizTheme } from '../../viz';
import { severityOrder, severityTone, toneColor, type HistogramBar } from './logModel';
import { TimeSeriesChart, type Series } from './TimeSeriesChart';

interface Props {
  id: string;
  bars: HistogramBar[];
  from: number;
  to: number;
  stepMs: number;
  onRange?: (from: number, to: number) => void;
  label: string;
}

/** Log volume per bucket as stacked bars by severity, with axes, the shared crosshair and drag-to-zoom. */
export const LogHistogram: React.FC<Props> = ({ id, bars, from, to, stepMs, onRange, label }) => {
  const theme = useVizTheme();
  const { series, times } = useMemo(() => {
    const by = new Map<string, Map<number, number>>();
    bars.forEach((b) => b.parts.forEach((p) => {
      const key = p.severity || '–';
      if (!by.has(key)) by.set(key, new Map());
      by.get(key)!.set(b.start, (by.get(key)!.get(b.start) || 0) + p.count);
    }));
    const list: Series[] = [...by.entries()].sort(([a], [b]) => severityOrder(a, b))
      .map(([key, points]) => ({ key, label: key, color: toneColor(severityTone(key), theme), points }));
    return { series: list, times: bars.map((b) => b.start) };
  }, [bars, theme]);
  return (
    <TimeSeriesChart id={id} series={series} times={times} from={from} to={to} stepMs={stepMs} display="bars" stacked
      unit="short" decimals={0} height={96} onZoom={onRange} label={label} />
  );
};
