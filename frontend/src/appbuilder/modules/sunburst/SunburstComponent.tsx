import React, { useState } from 'react';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, textWidth, inkOnFill } from '../../viz';
import { HoverTip, VizCard, useBoxSize, valueText } from '../vizkit';
import { heightOf, partition } from '../hierarchy/hierarchyModel';
import type { HNode, Slice } from '../hierarchy/hierarchyModel';
import { useHierarchyView } from '../hierarchy/useHierarchyView';
import { showSummary } from '../widgetSummary';

/**
 * Sunburst: the hierarchy as rings around the focused branch - first level
 * inside, deeper levels outside, angle = share of the value. A click on a ring
 * segment with children opens that branch (the breadcrumb and the centre lead
 * back), a leaf click is the page point event.
 */
const TAU = Math.PI * 2;

/** Annular sector from angle a0 to a1 (0..1 of the circle, clockwise from 12 o'clock). */
export const arcPath = (a0: number, a1: number, r0: number, r1: number): string => {
  const span = Math.min(a1 - a0, 0.99999);
  const s = a0 * TAU - Math.PI / 2;
  const e = (a0 + span) * TAU - Math.PI / 2;
  const large = span > 0.5 ? 1 : 0;
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
  return `M${p(r1, s)}A${r1},${r1} 0 ${large} 1 ${p(r1, e)}L${p(r0, e)}A${r0},${r0} 0 ${large} 0 ${p(r0, s)}Z`;
};

export const SunburstComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const theme = useVizTheme(component.properties?.palette);
  const v = useHierarchyView(component, editMode, pageId, theme, 'sunburst', 'Sunburst');
  const { t } = v;
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ node: HNode; x: number; y: number } | null>(null);

  const rings = Math.max(1, Math.min(4, heightOf(v.focus)));
  const radius = Math.max(40, Math.min(size.w, size.h) / 2 - 6);
  const fetch = radius * 0.26;
  const ring = (radius - fetch) / rings;
  const slices: Slice[] = partition(v.focus, rings).filter(s => s.a1 - s.a0 > 0.0015);
  const cx = size.w / 2;
  const cy = size.h / 2;

  const label = (s: Slice) => {
    const r0 = fetch + (s.level - 1) * ring;
    const mid = ((s.a0 + s.a1) / 2) * TAU - Math.PI / 2;
    const rm = r0 + ring / 2;
    const arcLen = (s.a1 - s.a0) * TAU * rm;
    const text = s.node.name;
    // horizontal text inside the segment: fits along the arc and the ring is tall enough
    if (ring < 14 || arcLen < 26) return null;
    const room = Math.min(arcLen * 0.85, ring * 1.6);
    let shown = text;
    while (shown.length > 2 && textWidth(shown, 10) > room) shown = shown.slice(0, -2);
    if (shown !== text) shown = shown.length > 3 ? `${shown.slice(0, -1)}…` : '';
    if (!shown) return null;
    return (
      <text
        key={`l${s.node.id}`}
        x={rm * Math.cos(mid)}
        y={rm * Math.sin(mid)}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={10}
        fill={inkOnFill(v.colorOf(s.node))}
        pointerEvents="none"
      >
        {shown}
      </text>
    );
  };

  const up = () => {
    if (v.focus.parent) v.setFocus(v.focus.parent);
  };
  // the total in the hole: compact when the full text does not fit
  const fullValue = valueText(v.focus.value, v.format);
  const centreValue = textWidth(fullValue, 13) <= 2 * (fetch - 8) ? fullValue : valueText(v.focus.value, 'compact');

  return (
    <VizCard
      theme={theme}
      title={v.title}
      showSummary={showSummary(component.properties)}
      summary={v.summary}
      legend={v.legend}
      loading={v.loading}
      error={v.error}
      empty={v.empty}
      emptyText={v.emptyText}
      tableColumns={v.tableColumns}
      tableRows={v.tableRows}
      exportRows={v.exportRows}
      notes={v.notes}
      exportMenu={v.opts.exportMenu}
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {v.breadcrumb}
        <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: v.plotMinHeight }} onMouseLeave={() => setHover(null)}>
          {size.w > 0 && size.h > 0 && (
            <svg
              data-export="chart"
              width={size.w}
              height={size.h}
              role="img"
              style={{ display: 'block', fontFamily: MARKS.fontFamily }}
              aria-label={t('widget.sunburst.aria', { defaultValue: 'Sunburst of {{name}}', name: v.focus.depth ? v.focus.name : v.summary })}
            >
              <g transform={`translate(${cx},${cy})`}>
                {slices.map(s => {
                  const r0 = fetch + (s.level - 1) * ring;
                  const clickable = v.clickable(s.node);
                  return (
                    <path
                      key={s.node.id}
                      d={arcPath(s.a0, s.a1, r0, r0 + ring)}
                      fill={v.colorOf(s.node)}
                      stroke={theme.surface}
                      strokeWidth={1.5}
                      opacity={
                        (hover && hover.node !== s.node && !hover.node.id.startsWith(s.node.id) && !s.node.id.startsWith(hover.node.id) ? 0.55 : 1) *
                        v.nodeOpacity(s.node)
                      }
                      style={{ cursor: clickable ? 'pointer' : 'default' }}
                      role={clickable ? 'button' : undefined}
                      aria-label={`${s.node.name}: ${valueText(s.node.value, v.format)}`}
                      onMouseMove={e => {
                        const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                        setHover({ node: s.node, x: e.clientX - box.left, y: e.clientY - box.top });
                      }}
                      onClick={() => v.onNodeClick(s.node)}
                    />
                  );
                })}
                {slices.map(label)}
                <circle r={fetch - 2} fill={theme.surface} stroke={theme.grid} style={{ cursor: v.focus.parent ? 'pointer' : 'default' }} onClick={up}>
                  {v.focus.parent && <title>{t('widget.hierarchy.up', { defaultValue: 'One level up' })}</title>}
                </circle>
                <text y={-6} textAnchor="middle" fontSize={11} fill={theme.ink.secondary} pointerEvents="none">
                  {v.focus.depth
                    ? v.focus.name.length > 16
                      ? `${v.focus.name.slice(0, 15)}…`
                      : v.focus.name
                    : t('widget.hierarchy.all', { defaultValue: 'All' })}
                </text>
                <text
                  y={10}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={600}
                  fill={theme.ink.primary}
                  pointerEvents="none"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {centreValue}
                </text>
              </g>
            </svg>
          )}
          {hover && (
            <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
              {v.tooltip(hover.node)}
            </HoverTip>
          )}
        </div>
      </div>
    </VizCard>
  );
};

export default SunburstComponent;
