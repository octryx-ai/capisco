import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useVizTheme } from '../../viz';
import { formatValue, momentText, setHoverTime, timeTicks, useHoverTime, valueTicks, type Unit } from './timeScale';

export interface Series {
  key: string;
  label: string;
  color: string;
  /** bucket start (epoch ms) -> value */
  points: Map<number, number>;
}

export interface Threshold { value: number; tone: 'warning' | 'critical' }

interface Props {
  id: string;
  series: Series[];
  times: number[];
  from: number;
  to: number;
  stepMs: number;
  display: 'line' | 'area' | 'bars';
  stacked: boolean;
  unit: Unit;
  decimals?: number;
  height: number;
  thresholds?: Threshold[];
  onZoom?: (from: number, to: number) => void;
  label: string;
}

const M0 = { right: 14, top: 10, bottom: 24 };

/** Room for the longest value label left of the plot (about 6.6 px per character at 11 px). */
export const leftFor = (labels: string[]): number => Math.max(32, Math.ceil(Math.max(0, ...labels.map((l) => l.length)) * 6.6) + 12);

/** Measures its box (a callback ref, so it also works for an element that appears later). */
export const useWidth = <T extends HTMLElement = HTMLDivElement>(): [(el: T | null) => void, number] => {
  const [width, setWidth] = useState(600);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    setWidth(Math.max(120, Math.floor(el.getBoundingClientRect().width)) || 600);
    observer.current = new ResizeObserver(([e]) => setWidth(Math.max(120, Math.floor(e.contentRect.width))));
    observer.current.observe(el);
  }, []);
  return [ref, width];
};

/**
 * A time series chart: lines, areas or bars, stacked or not, with the page's shared crosshair, a tooltip listing every
 * series at the moment under the pointer and drag-to-zoom.
 */
export const TimeSeriesChart: React.FC<Props> = (p) => {
  const theme = useVizTheme();
  const [box, width] = useWidth();
  const hover = useHoverTime();
  const [brush, setBrush] = useState<{ a: number; b: number } | null>(null);
  const span = Math.max(1, p.to - p.from);

  // stacked: each series sits on the sum of the ones before it (missing buckets count 0)
  const layers = useMemo(() => {
    const base = new Map<number, number>();
    return p.series.map((s) => {
      const rows = p.times.map((t) => {
        const v = s.points.get(t);
        const lo = p.stacked ? base.get(t) || 0 : 0;
        const hi = v === undefined ? (p.stacked ? lo : undefined) : lo + v;
        if (p.stacked && hi !== undefined) base.set(t, hi);
        return { t, lo, hi };
      });
      return { s, rows };
    });
  }, [p.series, p.times, p.stacked]);

  const all = layers.flatMap((l) => l.rows.map((r) => r.hi).filter((v): v is number => v !== undefined));
  const empty = all.length === 0;
  const ticks = empty ? [0, 1] : valueTicks(Math.min(0, ...all), Math.max(1e-9, ...all, ...(p.thresholds || []).map((th) => th.value)), 4, p.decimals === 0);
  const labels = empty ? ticks.map(() => '') : ticks.map((v) => formatValue(v, p.unit, p.decimals));
  const M = { ...M0, left: leftFor(labels) };
  const w = Math.max(10, width - M.left - M.right), h = Math.max(10, p.height - M.top - M.bottom);
  const x = (t: number) => M.left + ((t - p.from) / span) * w;
  const tOf = (px: number) => p.from + ((px - M.left) / w) * span;
  const yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const y = (v: number) => M.top + h - ((v - yMin) / (yMax - yMin || 1)) * h;

  const linePath = (rows: { t: number; hi?: number }[]) => {
    let d = '', pen = false;
    rows.forEach((r) => {
      if (r.hi === undefined) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(r.t).toFixed(1)},${y(r.hi).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const areaPath = (rows: { t: number; lo: number; hi?: number }[]) => {
    const kept = rows.filter((r) => r.hi !== undefined) as { t: number; lo: number; hi: number }[];
    if (!kept.length) return '';
    const top = kept.map((r, i) => `${i ? 'L' : 'M'}${x(r.t).toFixed(1)},${y(r.hi).toFixed(1)}`).join('');
    const bottom = [...kept].reverse().map((r) => `L${x(r.t).toFixed(1)},${y(r.lo).toFixed(1)}`).join('');
    return `${top}${bottom}Z`;
  };

  const nearest = (t: number) => p.times.reduce((best, c) => (Math.abs(c - t) < Math.abs(best - t) ? c : best), p.times[0]);
  const local = (e: React.PointerEvent) => e.clientX - (e.currentTarget as SVGElement).getBoundingClientRect().left;
  const onMove = (e: React.PointerEvent) => {
    const px = Math.min(M.left + w, Math.max(M.left, local(e)));
    if (brush) setBrush({ ...brush, b: px });
    setHoverTime(p.times.length ? nearest(tOf(px)) : tOf(px), p.id);
  };
  const onUp = () => {
    if (brush && Math.abs(brush.b - brush.a) > 6 && p.onZoom) {
      const [a, b] = [brush.a, brush.b].sort((m, n) => m - n);
      p.onZoom(tOf(a), tOf(b));
    }
    setBrush(null);
  };

  const at = hover.t !== null && hover.t >= p.from && hover.t <= p.to ? hover.t : null;
  const mine = at !== null && hover.source === p.id;
  const rows = mine ? p.series.map((s) => ({ s, v: s.points.get(at!) })).filter((r) => r.v !== undefined)
    .sort((a, b) => (b.v as number) - (a.v as number)) : [];
  const barW = Math.max(1, (p.stepMs / span) * w - 1);
  const xticks = timeTicks(p.from, p.to, w);
  const ink = theme.ink.muted;

  return (
    <div ref={box} className="apb-tel-chart" style={{ height: p.height }}>
      <svg width={width} height={p.height} role="img" aria-label={p.label} style={{ cursor: p.onZoom ? 'crosshair' : 'default', touchAction: 'pan-y' }}
        onPointerMove={onMove} onPointerLeave={() => { setHoverTime(null, null); setBrush(null); }}
        onPointerDown={(e) => { if (p.onZoom && e.button === 0) setBrush({ a: local(e), b: local(e) }); }} onPointerUp={onUp}>
        {ticks.map((v, i) => (
          <g key={v}>
            <line x1={M.left} x2={M.left + w} y1={y(v)} y2={y(v)} stroke={theme.grid} strokeWidth={1} />
            {labels[i] && <text x={M.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill={ink}>{labels[i]}</text>}
          </g>
        ))}
        {xticks.map((tk) => (
          <text key={tk.t} x={x(tk.t)} y={p.height - 6} textAnchor="middle" fontSize={11} fill={ink}>{tk.label}</text>
        ))}
        <line x1={M.left} x2={M.left + w} y1={M.top + h} y2={M.top + h} stroke={theme.axis} strokeWidth={1} />
        {(p.thresholds || []).map((th) => (
          <line key={`${th.tone}-${th.value}`} x1={M.left} x2={M.left + w} y1={y(th.value)} y2={y(th.value)}
            stroke={th.tone === 'critical' ? theme.status.critical : theme.status.warning} strokeDasharray="5 4" strokeWidth={1.2} />
        ))}
        {layers.map(({ s, rows: r }) => (
          <g key={s.key}>
            {p.display === 'bars' ? r.map((row) => (row.hi === undefined ? null : (
              <rect key={row.t} x={x(row.t)} y={y(row.hi)} width={barW} height={Math.max(0, y(row.lo) - y(row.hi))} fill={s.color} />
            ))) : (
              <>
                {(p.display === 'area' || p.stacked) && <path d={areaPath(r)} fill={s.color} fillOpacity={p.stacked ? 0.55 : 0.14} stroke="none" />}
                <path d={linePath(r)} fill="none" stroke={s.color} strokeWidth={1.6} strokeLinejoin="round" />
              </>
            )}
          </g>
        ))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={M.top} y2={M.top + h} stroke={theme.ink.secondary} strokeWidth={1} strokeDasharray={mine ? undefined : '3 3'} />}
        {mine && p.display !== 'bars' && rows.map(({ s }) => {
          const layer = layers.find((l) => l.s === s)?.rows.find((rr) => rr.t === at);
          return layer?.hi === undefined ? null : <circle key={s.key} cx={x(at!)} cy={y(layer.hi)} r={3.5} fill={s.color} stroke={theme.surface} strokeWidth={1.5} />;
        })}
        {brush && <rect x={Math.min(brush.a, brush.b)} y={M.top} width={Math.abs(brush.b - brush.a)} height={h} fill={theme.categorical[0]} fillOpacity={0.12} stroke={theme.categorical[0]} strokeOpacity={0.5} />}
      </svg>
      {mine && rows.length > 0 && !brush && (
        <div className="apb-tel-tip" style={x(at!) > width / 2 ? { right: width - x(at!) + 12 } : { left: x(at!) + 12 }}>
          <div className="apb-tel-tip-time">{momentText(at!)}</div>
          {rows.slice(0, 12).map(({ s, v }) => (
            <div key={s.key} className="apb-tel-tip-row">
              <i style={{ background: s.color }} /><span>{s.label}</span><b>{formatValue(v as number, p.unit, p.decimals)}</b>
            </div>
          ))}
          {rows.length > 12 && <div className="apb-tel-tip-more">+{rows.length - 12}</div>}
        </div>
      )}
    </div>
  );
};
