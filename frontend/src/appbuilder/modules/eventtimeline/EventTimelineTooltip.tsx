import React, { useContext } from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { resolveI18n } from '../../utils/textResolve';
import { CountryValue } from '../../components/country/CountryValue';
import { formatLabel, type EventRow, type LabelOptions, type TooltipField } from './eventModel';
import { instantLabel } from './timeScale';
import { InlineGlyph } from './look/glyphs';
import { hairline, TL_FONT } from './look/tokens';
import { ChartNotesContext, tooltipStyle } from '../../viz';
import type { HoverTarget, StyledEvent } from './views/types';

interface EventTimelineTooltipProps {
  pin: HoverTarget;
  theme: VizTheme;
  t: TFunc;
  timeZone: string;
  locale: string;
  styled: boolean;
  rowById: Map<string, EventRow>;
  subtitleField: string;
  countryField: string;
  tooltipFields: TooltipField[];
  labelOptions: LabelOptions;
  swatch: (category: string) => React.ReactNode;
  categoryLabel: (category: string) => string;
}

/** The tooltip of a hovered pin: a cluster's span and counts per category, or one event's time, label, category and fields. */
export function EventTimelineTooltip({
  pin,
  theme,
  t,
  timeZone,
  locale,
  styled,
  rowById,
  subtitleField,
  countryField,
  tooltipFields,
  labelOptions,
  swatch,
  categoryLabel
}: EventTimelineTooltipProps) {
  if (pin.cluster) {
    const counts = new Map<string, number>();
    pin.events.forEach(e => counts.set(e.category, (counts.get(e.category) || 0) + 1));
    return (
      <>
        <div style={{ fontWeight: 600 }}>{t('widget.eventtimeline.cluster', { defaultValue: '{{count}} events', count: pin.events.length })}</div>
        <div style={{ color: theme.ink.secondary }}>
          {instantLabel(pin.events[0].time, timeZone, locale)} – {instantLabel(pin.events[pin.events.length - 1].time, timeZone, locale)}
        </div>
        {[...counts.entries()].map(([category, count]) => (
          <div key={category}>
            {swatch(category)}
            {categoryLabel(category) || '–'}: {count}
          </div>
        ))}
        <div style={{ color: theme.ink.muted, marginTop: 2 }}>{t('widget.eventtimeline.clusterHint', { defaultValue: 'Click to zoom in' })}</div>
      </>
    );
  }
  const event = rowById.get(pin.id);
  if (!event) return null;
  const styledEvent = styled ? (pin.events[0] as StyledEvent) : null;
  const sub = styledEvent && subtitleField ? String(event.row[subtitleField] ?? '') : '';
  const country = styledEvent && countryField ? event.row[countryField] : null;
  return (
    <>
      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
        {styledEvent && <InlineGlyph icon={styledEvent.icon} size={14} stroke={theme.ink.secondary} />}
        {instantLabel(event.time, timeZone, locale)}
      </div>
      {event.label && <div style={styled ? { fontSize: 14, fontWeight: 600 } : undefined}>{event.label}</div>}
      {sub && <div style={{ color: theme.ink.secondary }}>{sub}</div>}
      {country !== null && country !== undefined && country !== '' && (
        <div>
          <CountryValue value={country} showCode={false} />
        </div>
      )}
      {event.category && (
        <div>
          {swatch(event.category)}
          {categoryLabel(event.category)}
        </div>
      )}
      {tooltipFields.map(f => (
        <div key={f.field}>
          <span style={{ color: theme.ink.secondary }}>{resolveI18n(f.label || f.field, t)}: </span>
          {formatLabel(event.row[f.field], event.row, { ...labelOptions, format: f.format || 'text' }) || '–'}
        </div>
      ))}
    </>
  );
}

/** Positions the tooltip next to the pointer inside the plot, in the styled or the classic look. */
export function EventTimelineTooltipBox({
  node,
  x,
  y,
  styled,
  theme,
  children
}: {
  node: HTMLElement;
  x: number;
  y: number;
  styled: boolean;
  theme: VizTheme;
  children: React.ReactNode;
}) {
  const rect = node.getBoundingClientRect();
  const left = Math.min(Math.max(0, x - rect.left + 12), Math.max(0, rect.width - 260));
  const look: React.CSSProperties = styled
    ? {
        background: theme.surface,
        color: theme.ink.primary,
        border: `1px solid ${hairline(theme)}`,
        borderRadius: 'var(--apb-radius-sm)',
        boxShadow: theme.mode === 'dark' ? 'none' : '0 6px 20px rgba(16,24,40,.12)',
        padding: '8px 10px',
        fontSize: 12,
        fontFamily: TL_FONT,
        minWidth: 160
      }
    : tooltipStyle(theme);
  return (
    <div
      role="tooltip"
      style={{
        ...look,
        position: 'absolute',
        left,
        top: Math.max(0, y - rect.top + 14),
        maxWidth: 260,
        pointerEvents: 'none',
        zIndex: 5,
        lineHeight: 1.45
      }}
    >
      {children}
    </div>
  );
}

/** The note under the plot: sample data, bundled stretches, skipped rows and a hit row limit. */
export function EventTimelineNotes({
  t,
  theme,
  sample,
  clustered,
  skipped,
  truncated
}: {
  t: TFunc;
  theme: VizTheme;
  sample: boolean;
  clustered: boolean;
  skipped: number;
  truncated: boolean;
}) {
  // With showNotes 'false' the usage hint goes; rows that are missing from the drawing are still named.
  const hints = useContext(ChartNotesContext);
  if (!(skipped > 0 || (clustered && hints) || truncated || sample)) return null;
  return (
    <div style={{ fontSize: 11, color: theme.ink.muted, paddingTop: 4 }}>
      {[
        sample ? t('widget.eventtimeline.sampleNote', { defaultValue: 'Sample data (editor preview).' }) : '',
        clustered && hints ? t('widget.eventtimeline.clusteredNote', { defaultValue: 'Dense stretches are bundled; click a bundle or zoom in to see its events.' }) : '',
        skipped > 0 ? t('widget.eventtimeline.skippedNote', { defaultValue: '{{count}} rows without a readable time were skipped.', count: skipped }) : '',
        truncated ? t('widget.eventtimeline.truncatedNote', { defaultValue: 'The query hit its row limit; older or newer events may be missing.' }) : ''
      ]
        .filter(Boolean)
        .join(' ')}
    </div>
  );
}
