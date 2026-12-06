import React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { formatNumber } from '../../viz/format';
import { vizToolbarVars } from '../../viz/VizToolbar';
import { resolveI18n } from '../../utils/textResolve';
import type { GraphEdge } from './graphModel';
import { edgeColor } from './graphVisuals';
import { inheritedTypeOf } from './graphCategoryColors';
import { fillTone, strokeTone } from './graphPresets';

/** The colour a legend shows for a type: the drawn tone of the style (classic keeps the raw colour). */
export const graphLegendTone = (preset: string, theme: Pick<VizTheme, 'mode'>, raw: string) =>
  preset === 'classic' ? raw : preset === 'solid' ? fillTone(raw, theme.mode) : strokeTone(raw, theme.mode);

interface GraphLegendChipsProps {
  theme: VizTheme;
  t: TFunc;
  groups: string[];
  hiddenGroups: ReadonlySet<string>;
  toggleGroup: (group: string) => void;
  preset: string;
  groupColor: (group: string) => string;
  typeLabel: (group: string) => string;
  typeCounts: Map<string, number>;
  outcomes: Array<{ key: string; value: string; count: number }>;
  hiddenOutcomes: ReadonlySet<string>;
  setHiddenOutcomes: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>;
  edgeColors: Parameters<typeof edgeColor>[1];
  edgeOrder: string[];
  edgeColorItems: Parameters<typeof edgeColor>[3];
  rangeControl: React.ReactNode;
}

/** The graph legend as chips that hide node types and edge outcomes, with the range control at the end of the row. */
export function GraphLegendChips({
  theme,
  t,
  groups,
  hiddenGroups,
  toggleGroup,
  preset,
  groupColor,
  typeLabel,
  typeCounts,
  outcomes,
  hiddenOutcomes,
  setHiddenOutcomes,
  edgeColors,
  edgeOrder,
  edgeColorItems,
  rangeControl
}: GraphLegendChipsProps) {
  const toggleOutcome = (key: string) =>
    setHiddenOutcomes(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const legendTone = (raw: string) => graphLegendTone(preset, theme, raw);
  const outcomeColor = (value: string) =>
    edgeColor({ id: '', source: '', target: '', data: {}, colorValues: [value] } as GraphEdge, edgeColors, edgeOrder, edgeColorItems);
  // Outcomes that only repeat a node type in its colour are already explained by the type chip
  const shown = outcomes.filter(o => !inheritedTypeOf(o.value, groups, outcomeColor(o.value), groupColor));
  const outcomeLabel = (value: string) => {
    const item = edgeColorItems.find(i => String(i.sourceValue || '').toLowerCase() === value.toLowerCase());
    return item ? resolveI18n(item.textValue || item.displayValue || value, t) : value;
  };
  return (
    <div className="apb-vtb__chips" data-graph-legend="" style={{ ...vizToolbarVars(theme), padding: '0 2px 8px' }}>
      {groups.map(g => {
        const off = hiddenGroups.has(g);
        return (
          <button
            key={`type:${g}`}
            type="button"
            className="apb-vtb__chip"
            aria-pressed={!off}
            data-legend-type={g}
            title={
              off
                ? t('widget.graph.showType', { defaultValue: 'Show this type again' })
                : t('widget.graph.hideType', { defaultValue: 'Hide all nodes of this type' })
            }
            onClick={() => toggleGroup(g)}
          >
            <span className="apb-vtb__dot" style={{ background: legendTone(groupColor(g)) }} />
            <span>{typeLabel(g)}</span>
            <small>{formatNumber(typeCounts.get(g) ?? 0, 0)}</small>
          </button>
        );
      })}
      {groups.length > 0 && shown.length > 0 && <span className="apb-vtb__chip-sep" aria-hidden />}
      {shown.map(o => {
        const off = hiddenOutcomes.has(o.key);
        const color = outcomeColor(o.value) || theme.ink.muted;
        return (
          <button
            key={`outcome:${o.key}`}
            type="button"
            className="apb-vtb__chip"
            aria-pressed={!off}
            data-legend-outcome={o.key}
            title={
              off
                ? t('widget.graph.showOutcome', { defaultValue: 'Show these connections again' })
                : t('widget.graph.hideOutcome', { defaultValue: 'Hide the connections with this outcome' })
            }
            onClick={() => toggleOutcome(o.key)}
          >
            <span aria-hidden style={{ width: 14, height: 0, borderTop: `2px solid ${color}`, borderRadius: 0 }} />
            <span>{outcomeLabel(o.value)}</span>
            <small>{formatNumber(o.count, 0)}</small>
          </button>
        );
      })}
      {rangeControl && <span style={{ marginLeft: 'auto' }}>{rangeControl}</span>}
    </div>
  );
}
