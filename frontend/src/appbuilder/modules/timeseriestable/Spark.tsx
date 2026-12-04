import React from 'react';
import type { TsPoint } from './timeSeriesTableModel';

/**
 * The sparkline of one row: a 2px line over the row's own range, the last point as a dot (it is the
 * "current" value of the row). Gaps (null) break the line.
 */
export const sparkPath = (points: TsPoint[], w: number, h: number, pad = 3): { d: string; last: { x: number; y: number } | null } => {
  const vals = points.map(p => p.v).filter((v): v is number => v !== null);
  if (points.length === 0 || vals.length === 0) return { d: '', last: null };
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number) => (t1 === t0 ? w / 2 : pad + ((t - t0) / (t1 - t0)) * (w - 2 * pad));
  const y = (v: number) => (hi === lo ? h / 2 : h - pad - ((v - lo) / span) * (h - 2 * pad));
  let d = '';
  let pen = false;
  let last: { x: number; y: number } | null = null;
  points.forEach(p => {
    if (p.v === null) { pen = false; return; }
    const px = x(p.t).toFixed(1);
    const py = y(p.v).toFixed(1);
    d += `${pen ? 'L' : 'M'}${px},${py}`;
    pen = true;
    last = { x: Number(px), y: Number(py) };
  });
  return { d, last };
};

export const Spark: React.FC<{ points: TsPoint[]; w: number; h: number; color: string; ink: string }> = ({ points, w, h, color, ink }) => {
  const { d, last } = sparkPath(points, w, h);
  return (
    <svg width={w} height={h} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      {d && <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />}
      {last && <circle cx={(last as any).x} cy={(last as any).y} r={2.5} fill={ink} />}
    </svg>
  );
};
