import React from 'react';
import { instantLabel } from './timeScale';
import { hairline } from './look/tokens';
import { StatusMark } from './look/glyphs';
import type { MarkerView } from './views/types';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import type { StatusLevel } from '../graph/graphPresets';

/** The category chips of the legend (toneChips): with counts (default), without counts, or none. */
export type ToneChips = 'counts' | 'plain' | 'off';
export const toneChipsMode = (raw: unknown): ToneChips => (raw === 'off' || raw === 'false' ? 'off' : raw === 'plain' ? 'plain' : 'counts');

type EventTimelineLegendProps = {
  t: TFunc;
  theme: VizTheme;
  styled: boolean;
  chips?: ToneChips;
  categories: string[];
  colors: Map<string, { color: string; label: string }>;
  lookOf: (category: string) => { color: string; level: StatusLevel; label: string };
  events: Array<{ category: string }>;
  hidden: ReadonlySet<string>;
  setHidden: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>;
  markers: MarkerView[];
  locale: string;
  timeZone: string;
};

/** The legend row of the event timeline: category chips that hide categories, the marker keys and the time zone. */
export function EventTimelineLegend({
  t,
  theme,
  styled,
  chips = 'counts',
  categories,
  colors,
  lookOf,
  events,
  hidden,
  setHidden,
  markers,
  locale,
  timeZone
}: EventTimelineLegendProps) {
  const legend = (chips === 'off' ? [] : categories).map(category => ({
    category,
    ...(colors.get(category) || { color: theme.categorical[0], label: category }),
    look: lookOf(category),
    count: events.filter(e => e.category === category).length
  }));
  const toggle = (category: string) =>
    setHidden(prev => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  return (
    <>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: styled ? 6 : 12,
          marginBottom: styled ? 8 : 4,
          fontSize: 11,
          color: theme.ink.secondary
        }}
      >
        {legend.length > 0 &&
          legend.map(entry => {
            const off = hidden.has(entry.category);
            return styled ? (
              <button
                key={entry.category}
                type="button"
                aria-pressed={!off}
                title={t('widget.eventtimeline.toggleCategory', { defaultValue: 'Show or hide' })}
                onClick={() => toggle(entry.category)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 24,
                  padding: '0 9px 0 7px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  fontSize: 12,
                  fontFamily: 'inherit',
                  background: theme.surface,
                  color: theme.ink.primary,
                  border: `1px ${off ? 'dashed' : 'solid'} ${off ? theme.axis : hairline(theme)}`,
                  opacity: off ? 0.55 : 1
                }}
              >
                <StatusMark level={entry.look.level} color={entry.look.color} surface={theme.surface} size={11} hollow={entry.look.level === 'good'} />
                <span style={{ textDecoration: off ? 'line-through' : undefined, fontWeight: 500 }}>{entry.look.label || '–'}</span>
                {chips === 'counts' && <span style={{ color: theme.ink.muted, fontVariantNumeric: 'tabular-nums' }}>{entry.count}</span>}
              </button>
            ) : (
              <button
                key={entry.category}
                type="button"
                aria-pressed={!off}
                title={t('widget.eventtimeline.toggleCategory', { defaultValue: 'Show or hide' })}
                onClick={() => toggle(entry.category)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: 0,
                  padding: 0,
                  background: 'transparent',
                  color: 'inherit',
                  cursor: 'pointer',
                  fontSize: 11,
                  opacity: off ? 0.45 : 1,
                  fontFamily: 'inherit'
                }}
              >
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: entry.color }} />
                <span style={{ textDecoration: off ? 'line-through' : undefined }}>{entry.label || '–'}</span>
                {chips === 'counts' && <span style={{ color: theme.ink.muted }}>{entry.count}</span>}
              </button>
            );
          })}
        {markers
          .filter(m => m.label)
          .map(m => (
            <span
              key={`marker-legend-${m.key}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: styled ? 6 : 0 }}
              title={instantLabel(m.time, timeZone, locale)}
            >
              <span style={{ width: styled ? 1.5 : 2, height: 12, background: m.color, borderRadius: 0 }} />
              <span>{m.label}</span>
              <span style={{ color: theme.ink.muted }}>{instantLabel(m.time, timeZone, locale)}</span>
            </span>
          ))}
        <span style={{ marginLeft: 'auto', color: theme.ink.muted }} title={t('widget.eventtimeline.timeZoneTip', { defaultValue: 'Times in this time zone' })}>
          {timeZone}
        </span>
      </div>
    </>
  );
}

/** The small category mark in tooltips: the status shape in the styled views, a coloured dot in the classic one. */
export function CategorySwatch({
  styled,
  look,
  color,
  theme
}: {
  styled: boolean;
  look: { level: StatusLevel; color: string };
  color: string;
  theme: VizTheme;
}) {
  return styled ? (
    <span style={{ display: 'inline-flex', marginRight: 6, verticalAlign: '-1px' }}>
      <StatusMark level={look.level} color={look.color} surface={theme.surface} size={10} />
    </span>
  ) : (
    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: color, marginRight: 6 }} />
  );
}
