import React, { useState } from 'react';
import { useVizTheme } from '../../viz';
import { leftFor, useWidth } from './TimeSeriesChart';
import { colorOf } from './seriesModel';
import { formatValue, momentText, timeTicks } from './timeScale';
import { durationText } from './traceModel';

export interface TraceRow { trace_id: string; time: string; service: string; name: string; duration_ms: number; spans: number; errors: number }

interface Props {
  rows: TraceRow[];
  from: number;
  to: number;
  height?: number;
  selected?: string;
  onPick: (traceId: string) => void;
  onZoom?: (from: number, to: number) => void;
  label: string;
}

const M0 = { right: 14, top: 10, bottom: 24 };

/** Traces as points: start over duration (log scale), errors in red; a click opens the trace, dragging zooms. */
export const TraceScatter: React.FC<Props> = ({ rows, from, to, height = 170, selected, onPick, onZoom, label }) => {
  const theme = useVizTheme();
  const [box, width] = useWidth();
  const [hover, setHover] = useState<TraceRow | null>(null);
  const [brush, setBrush] = useState<{ a: number; b: number } | null>(null);
  const span = Math.max(1, to - from);
  const durations = rows.map((r) => Math.max(0.01, Number(r.duration_ms) || 0));
  const lo = Math.floor(Math.log10(Math.min(1, ...durations))), hi = Math.ceil(Math.log10(Math.max(10, ...durations)));
  const decades = Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i));
  const M = { ...M0, left: leftFor(decades.map((d) => formatValue(d, 'ms'))) };
  const w = Math.max(10, width - M.left - M.right), h = Math.max(10, height - M.top - M.bottom);
  const x = (t: number) => M.left + ((t - from) / span) * w;
  const y = (ms: number) => M.top + h - ((Math.log10(Math.max(0.01, ms)) - lo) / Math.max(1, hi - lo)) * h;
  const local = (e: React.PointerEvent) => e.clientX - (e.currentTarget as SVGElement).getBoundingClientRect().left;
  return (
    <div ref={box} className="apb-tel-chart" style={{ height }}>
      <svg width={width} height={height} role="img" aria-label={label} style={{ cursor: onZoom ? 'crosshair' : 'default' }}
        onPointerDown={(e) => { if (onZoom && e.button === 0 && !(e.target as Element).closest('circle')) setBrush({ a: local(e), b: local(e) }); }}
        onPointerMove={(e) => brush && setBrush({ ...brush, b: local(e) })}
        onPointerUp={() => {
          if (brush && Math.abs(brush.b - brush.a) > 6 && onZoom) {
            const [a, b] = [brush.a, brush.b].sort((m, n) => m - n);
            onZoom(from + ((a - M.left) / w) * span, from + ((b - M.left) / w) * span);
          }
          setBrush(null);
        }}
        onPointerLeave={() => { setBrush(null); setHover(null); }}>
        {decades.map((d) => (
          <g key={d}>
            <line x1={M.left} x2={M.left + w} y1={y(d)} y2={y(d)} stroke={theme.grid} />
            <text x={M.left - 6} y={y(d) + 4} textAnchor="end" fontSize={11} fill={theme.ink.muted}>{formatValue(d, 'ms')}</text>
          </g>
        ))}
        {timeTicks(from, to, w).map((tk) => (
          <text key={tk.t} x={x(tk.t)} y={height - 6} textAnchor="middle" fontSize={11} fill={theme.ink.muted}>{tk.label}</text>
        ))}
        {rows.map((r) => {
          const err = Number(r.errors) > 0;
          const on = r.trace_id === selected;
          return (
            <circle key={r.trace_id} cx={x(Date.parse(r.time))} cy={y(Number(r.duration_ms))} r={on ? 6 : err ? 4.5 : 3.5}
              fill={err ? theme.status.critical : colorOf(r.service, theme.categorical)} fillOpacity={err || on ? 0.95 : 0.6}
              stroke={on ? theme.ink.primary : theme.surface} strokeWidth={on ? 2 : 0.8} style={{ cursor: 'pointer' }}
              onPointerEnter={() => setHover(r)} onPointerLeave={() => setHover(null)} onClick={() => onPick(r.trace_id)}>
              <title>{`${r.service}: ${r.name} – ${durationText(Number(r.duration_ms))}`}</title>
            </circle>
          );
        })}
        {brush && <rect x={Math.min(brush.a, brush.b)} y={M.top} width={Math.abs(brush.b - brush.a)} height={h} fill={theme.categorical[0]} fillOpacity={0.12} />}
      </svg>
      {hover && (
        <div className="apb-tel-tip" style={x(Date.parse(hover.time)) > width / 2 ? { right: width - x(Date.parse(hover.time)) + 12 } : { left: x(Date.parse(hover.time)) + 12 }}>
          <div className="apb-tel-tip-time">{momentText(Date.parse(hover.time))}</div>
          <div className="apb-tel-tip-row"><i style={{ background: colorOf(hover.service, theme.categorical) }} /><span>{hover.service}: {hover.name}</span></div>
          <div className="apb-tel-tip-row"><span>{durationText(Number(hover.duration_ms))} · {hover.spans} spans{Number(hover.errors) > 0 ? ` · ${hover.errors} errors` : ''}</span></div>
        </div>
      )}
    </div>
  );
};
