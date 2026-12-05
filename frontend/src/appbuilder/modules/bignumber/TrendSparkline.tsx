import React, { useMemo, useState } from 'react';
import { MARKS, formatNumber, seriesColor, tooltipStyle } from '../../viz';
import type { VizTheme } from '../../viz';
import { useBoxSize } from '../vizkit/useBoxSize';
import type { TrendPoint } from './trendSeries';

const SPARK_HEIGHT = 48;
// Below this the line has no readable slope (pad 7 above and below), so it is left out rather than cut by the tile.
const SPARK_MIN_HEIGHT = 22;

/**
 * Sparkline of a key-figure tile without a legend: the trend steps back as context and only the current point carries
 * the series colour. It measures its box through a callback ref and draws inside it, up to 48px high, shrinking with a
 * short fixed-height tile so the line and the end dot are never clipped.
 */
export const TrendSparkline: React.FC<{ series: TrendPoint[]; theme: VizTheme; ariaLabel: string; marginTop?: number }> = ({
  series,
  theme,
  ariaLabel,
  marginTop = 8
}) => {
  const { ref, size } = useBoxSize();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  const spark = useMemo(() => {
    if (series.length < 2 || size.w < 40 || size.h < SPARK_MIN_HEIGHT) return null;
    const pad = MARKS.dotRadius + 3;
    const w = size.w;
    const h = Math.min(size.h, SPARK_HEIGHT);
    const values = series.map(p => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || Math.abs(max) || 1;
    const step = (w - pad * 2) / (series.length - 1);
    const points = series.map((p, i) => ({ ...p, x: pad + i * step, y: pad + (1 - (p.value - min) / span) * (h - pad * 2) }));
    return { w, h, points, path: points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') };
  }, [series, size.w, size.h]);

  return (
    <div ref={ref} data-testid="trend-sparkline" style={{ height: SPARK_HEIGHT, flex: '0 1 auto', minHeight: 0, overflow: 'hidden', marginTop }}>
      {spark && (
        <svg width={spark.w} height={spark.h} role="img" aria-label={ariaLabel} style={{ display: 'block' }}>
          <path d={spark.path} fill="none" stroke={theme.deemphasis} strokeWidth={MARKS.lineWidth} strokeLinejoin="round" strokeLinecap="round" />
          {spark.points.map((p, i) => (
            <g key={i}>
              {i === spark.points.length - 1 && (
                <circle cx={p.x} cy={p.y} r={MARKS.dotRadius} fill={seriesColor(theme, 0)} stroke={theme.surface} strokeWidth={2} />
              )}
              {/* Hit area at least 24px, so that every point has a tooltip */}
              <rect
                x={p.x - MARKS.hitTarget / 2}
                y={0}
                width={MARKS.hitTarget}
                height={spark.h}
                fill="transparent"
                onMouseMove={e => setTip({ x: e.clientX, y: e.clientY, lines: [p.label, formatNumber(p.value, Number.isInteger(p.value) ? 0 : 2)] })}
                onMouseLeave={() => setTip(null)}
              />
            </g>
          ))}
        </svg>
      )}
      {tip && (
        <div style={{ ...tooltipStyle(theme), position: 'fixed', left: tip.x + 12, top: tip.y + 12, pointerEvents: 'none', zIndex: 60 }}>
          {tip.lines.map((line, i) => (
            <div key={i} style={{ color: i === 0 ? theme.ink.primary : theme.ink.secondary }}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
