import React, { useMemo, useRef } from 'react';
import type { VizTheme } from '../../../viz/theme';
import { accentColor, hairline, neutralInk, TL_FONT } from '../look/tokens';
import { dragMinimap, minimapWindow } from '../styleModel';
import { shortInstantLabel } from '../timeScale';

/**
 * Overview strip under the track and card styles: every event of the whole extent as a tick (critical ones
 * in their colour), the shown range as a window. Drag the window to pan, its edges to change the range,
 * click beside it to jump there.
 */
export const Minimap: React.FC<{
  theme: VizTheme;
  x: number;
  y: number;
  width: number;
  height: number;
  full: [number, number];
  view: [number, number];
  events: Array<{ time: number; critical: boolean }>;
  timeZone: string;
  locale: string;
  label: string;
  onChange: (view: [number, number]) => void;
}> = ({ theme, x, y, width, height, full, view, events, timeZone, locale, label, onChange }) => {
  const accent = accentColor(theme);
  const drag = useRef<{ mode: 'move' | 'start' | 'end'; x0: number; full: [number, number]; view: [number, number] } | null>(null);
  const win = minimapWindow(full, view, width);
  const span = full[1] - full[0] || 1;
  // One tick per pixel column at most: 1000+ events stay a few hundred lines
  const columns = useMemo(() => {
    const cols = new Map<number, boolean>();
    events.forEach(e => {
      const col = Math.round(((e.time - full[0]) / span) * width);
      if (col < 0 || col > width) return;
      cols.set(col, cols.get(col) || false || e.critical);
    });
    return [...cols.entries()];
  }, [events, full, span, width]);

  const localX = (event: React.PointerEvent) => {
    const svg = (event.currentTarget as SVGGraphicsElement).ownerSVGElement;
    const rect = svg?.getBoundingClientRect();
    return rect ? event.clientX - rect.left - x : 0;
  };
  const onDown = (event: React.PointerEvent) => {
    event.stopPropagation();
    const px = localX(event);
    let mode: 'move' | 'start' | 'end' = 'move';
    let current = view;
    if (Math.abs(px - win.x) <= 6) mode = 'start';
    else if (Math.abs(px - (win.x + win.w)) <= 6) mode = 'end';
    else if (px < win.x || px > win.x + win.w) {
      // jump: centre the range on the clicked moment, then drag from there
      const at = full[0] + (px / width) * span;
      const half = (view[1] - view[0]) / 2;
      current = [at - half, at + half];
      onChange(current);
    }
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    drag.current = { mode, x0: px, full, view: current };
  };
  const onMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    onChange(dragMinimap(d.full, d.view, width, d.mode, localX(event) - d.x0));
  };
  const onUp = () => {
    drag.current = null;
  };

  const barTop = y + 2,
    barH = height - 16;
  return (
    <g
      data-no-pan=""
      role="group"
      aria-label={label}
      fontFamily={TL_FONT}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      style={{ cursor: 'ew-resize' }}
    >
      <rect x={x} y={barTop} width={width} height={barH} rx={4} fill={theme.surface} stroke={hairline(theme)} strokeWidth={1} />
      {columns.map(([col, critical]) => (
        <line
          key={col}
          x1={x + col}
          x2={x + col}
          y1={critical ? barTop + 3 : barTop + barH * 0.45}
          y2={barTop + barH - 3}
          stroke={critical ? theme.status.critical : neutralInk(theme)}
          strokeWidth={1}
          pointerEvents="none"
        />
      ))}
      {/* outside the window steps back */}
      <rect x={x} y={barTop} width={Math.max(0, win.x)} height={barH} fill={theme.surface} fillOpacity={0.55} pointerEvents="none" />
      <rect
        x={x + win.x + win.w}
        y={barTop}
        width={Math.max(0, width - win.x - win.w)}
        height={barH}
        fill={theme.surface}
        fillOpacity={0.55}
        pointerEvents="none"
      />
      <rect
        x={x + win.x}
        y={barTop}
        width={win.w}
        height={barH}
        rx={3}
        fill={accent}
        fillOpacity={0.08}
        stroke={accent}
        strokeWidth={1.25}
        style={{ cursor: 'grab' }}
      />
      <rect x={x + win.x - 2} y={barTop + barH / 2 - 6} width={4} height={12} rx={2} fill={accent} pointerEvents="none" />
      <rect x={x + win.x + win.w - 2} y={barTop + barH / 2 - 6} width={4} height={12} rx={2} fill={accent} pointerEvents="none" />
      <text x={x} y={y + height - 2} fontSize={10} fill={theme.ink.muted} pointerEvents="none">
        {shortInstantLabel(full[0], timeZone, locale)}
      </text>
      <text x={x + width} y={y + height - 2} fontSize={10} textAnchor="end" fill={theme.ink.muted} pointerEvents="none">
        {shortInstantLabel(full[1], timeZone, locale)}
      </text>
    </g>
  );
};
