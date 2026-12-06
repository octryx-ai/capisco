import React, { useState } from 'react';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, textWidth, inkOnFill } from '../../viz';
import { HoverTip, VizCard, useBoxSize, valueText } from '../vizkit';
import { heightOf, partition } from '../hierarchy/hierarchyModel';
import type { HNode } from '../hierarchy/hierarchyModel';
import { useHierarchyView } from '../hierarchy/useHierarchyView';
import { showSummary } from '../widgetSummary';

/**
 * Partition (icicle): the hierarchy as columns from left (first level) to right (deepest), the height of a
 * block = its share of the focused branch. Reads like a table of contents of the total: long labels have
 * room, which the sunburst does not give them.
 */
const truncate = (text: string, room: number, size: number) => {
  if (textWidth(text, size) <= room) return text;
  let s = text;
  while (s.length > 1 && textWidth(`${s}…`, size) > room) s = s.slice(0, -1);
  return s.length > 1 ? `${s}…` : '';
};

export const PartitionComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const theme = useVizTheme(component.properties?.palette);
  const v = useHierarchyView(component, editMode, pageId, theme, 'partition', 'Partition');
  const { t } = v;
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ node: HNode; x: number; y: number } | null>(null);

  const cols = Math.max(1, Math.min(4, heightOf(v.focus)));
  const colW = size.w / cols;
  const slices = partition(v.focus, cols).filter(s => (s.a1 - s.a0) * size.h >= 0.5);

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
              aria-label={t('widget.partition.aria', { defaultValue: 'Partition of {{name}}', name: v.focus.depth ? v.focus.name : v.summary })}
            >
              {slices.map(s => {
                const x = (s.level - 1) * colW;
                const y = s.a0 * size.h;
                const h = (s.a1 - s.a0) * size.h;
                const fill = v.colorOf(s.node);
                const clickable = v.clickable(s.node);
                const showName = h >= 14 && colW >= 40;
                const showValue = h >= 30;
                const ink = inkOnFill(fill);
                return (
                  <g
                    key={s.node.id}
                    opacity={
                      (hover && hover.node !== s.node && !hover.node.id.startsWith(s.node.id) && !s.node.id.startsWith(hover.node.id) ? 0.55 : 1) *
                      v.nodeOpacity(s.node)
                    }
                    style={{ cursor: clickable ? 'pointer' : 'default' }}
                    onMouseMove={e => {
                      const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                      setHover({ node: s.node, x: e.clientX - box.left, y: e.clientY - box.top });
                    }}
                    onClick={() => v.onNodeClick(s.node)}
                  >
                    <rect
                      x={x + 1}
                      y={y + 1}
                      width={Math.max(0, colW - 2)}
                      height={Math.max(0.5, h - 2)}
                      rx={Math.min(4, h / 3)}
                      fill={fill}
                      role={clickable ? 'button' : undefined}
                      aria-label={`${s.node.name}: ${valueText(s.node.value, v.format)}`}
                    />
                    {showName && (
                      <text
                        x={x + 8}
                        y={y + (showValue ? 15 : h / 2)}
                        dominantBaseline={showValue ? 'auto' : 'central'}
                        fontSize={11}
                        fontWeight={600}
                        fill={ink}
                        pointerEvents="none"
                      >
                        {truncate(s.node.name, colW - 16, 11)}
                      </text>
                    )}
                    {showValue && (
                      <text x={x + 8} y={y + 29} fontSize={10} fill={ink} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {valueText(s.node.value, v.format)}
                      </text>
                    )}
                  </g>
                );
              })}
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

export default PartitionComponent;
