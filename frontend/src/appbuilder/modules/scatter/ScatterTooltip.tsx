import React from 'react';
import { tooltipStyle, formatNumber, tabularNums } from '../../viz';
import type { VizTheme } from '../../viz';
import { fieldLabel } from '../../utils/fieldLabels';
import type { TFunc } from '../../../utils/translateFunction';
import type { Point } from './scatterPoints';

interface ScatterTooltipProps {
  active: Point & { px: number; py: number };
  theme: VizTheme;
  size: { w: number; h: number };
  xField: string;
  yField: string;
  seriesField: string;
  sizeField: string;
  colorOf: (series: string) => string;
  t: TFunc;
}

/** Tooltip of the point under the pointer, kept inside the plot box. */
export const ScatterTooltip: React.FC<ScatterTooltipProps> = ({ active, theme, size, xField, yField, seriesField, sizeField, colorOf, t }) => (
  <div
    style={{
      ...tooltipStyle(theme),
      position: 'absolute',
      left: Math.min(active.px + 12, Math.max(0, size.w - 190)),
      top: Math.max(0, Math.min(active.py - 8, size.h - 90)),
      pointerEvents: 'none',
      whiteSpace: 'nowrap'
    }}
  >
    {seriesField && (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
        <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: colorOf(active.series) }} />
        <span style={{ color: theme.ink.secondary }}>{active.series}</span>
      </div>
    )}
    <div style={tabularNums}>{fieldLabel(xField, t)}: {formatNumber(active.x, Number.isInteger(active.x) ? 0 : 2)}</div>
    <div style={tabularNums}>{fieldLabel(yField, t)}: {formatNumber(active.y, Number.isInteger(active.y) ? 0 : 2)}</div>
    {sizeField && (
      <div style={tabularNums}>
        {fieldLabel(sizeField, t)}: {active.size === null ? '-' : formatNumber(active.size, Number.isInteger(active.size) ? 0 : 2)}
      </div>
    )}
  </div>
);
