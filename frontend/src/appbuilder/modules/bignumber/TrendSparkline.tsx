import React, { useMemo, useState } from 'react';
import { MARKS, formatNumber, seriesColor, tooltipStyle } from '../../viz';
import type { VizTheme } from '../../viz';
import { useBoxSize } from '../vizkit/useBoxSize';
import type { TrendPoint } from './trendSeries';

const SPARK_HEIGHT = 48;

/**
 * Sparkline of a key-figure tile without a legend: the trend steps back as context and only the current point carries
 * the series colour. It measures its own width through a callback ref, so it draws as soon as its box is laid out.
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
    if (series.length < 2 || size.w <= 0) return null;
    const pad = MARKS.dotRadius + 3;
    const w = Math.max(size.w, 40);
    const h = SPARK_HEIGHT;
    const values = series.map(p => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || Math.abs(max) || 1;
    const step = (w - pad * 2) / (series.length - 1);
    const points = series.map((p, i) => ({ ...p, x: pad + i * step, y: pad + (1 - (p.value - min) / span) * (h - pad * 2) }));
    return { w, h, points, path: points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') };
  }, [series, size.w]);

  return (
    <div ref={ref} data-testid="trend-sparkline" style={{ flex: 1, minHeight: SPARK_HEIGHT, marginTop }}>
      {spark && (
        <svg width={spark.w} height={spark.h} role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible' }}>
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
