import React from 'react';
import { useVizTheme } from '../../viz';
import { resolveIcon } from '../../utils/AppIcon';
import { LINE_ICONS } from '../../icons/lineIcons';
import { accentColor, hairline, neutralInk, statusLevel, statusTone, strokeTone, TL_FONT } from '../eventtimeline/look/tokens';
import { iconKeyOf, InlineGlyph, StatusMark } from '../eventtimeline/look/glyphs';
import { clockText, OutlineTime, withDayHeaders } from './outlineModel';

export interface OutlineEntry {
  key: string | number;
  time: OutlineTime | null;
  /** Time text as the classic list shows it (used without day headers). */
  timeText: string;
  title: React.ReactNode;
  text: React.ReactNode;
  icon: string;
  /** Explicit colour of the row (colour field) or ''. */
  color: string;
  /** Status value (status field) or ''. */
  status: string;
  statusLabel: string;
}

/**
 * The outline look of the vertical timeline: the same language as the graph
 * and event timeline styles. Day headers, a light disc with a line icon per
 * event on a neutral rail, the status as a small shape on the disc plus a
 * quiet pill, the clock time at the right.
 */
export const TimelineOutline: React.FC<{ entries: OutlineEntry[]; dayHeaders: boolean; locale: string }> = ({ entries, dayHeaders, locale }) => {
  const theme = useVizTheme();
  const accent = accentColor(theme);
  const items = dayHeaders ? withDayHeaders(entries, e => e.time, locale) : entries.map((row, index) => ({ kind: 'row' as const, row, index, time: row.time }));
  const lastRow = entries.length - 1;
  return (
    <ol className="apb-timeline-outline" style={{ listStyle: 'none', margin: 0, padding: 0, fontFamily: TL_FONT }}>
      {items.map(item => {
        if (item.kind === 'day') {
          return (
            <li
              key={item.key}
              aria-hidden="true"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                margin: '2px 0 8px',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '.02em',
                color: theme.ink.muted
              }}
            >
              <span style={{ whiteSpace: 'nowrap' }}>{item.label}</span>
              <span style={{ flex: 1, height: 1, background: theme.grid }} />
            </li>
          );
        }
        const e = item.row;
        const level = e.status ? statusLevel(e.status, e.color || undefined) : 'mark';
        const tone = e.color || (level !== 'mark' ? statusTone(level, theme, accent) : accent);
        const ring = strokeTone(tone, theme.mode);
        const key = iconKeyOf(e.icon);
        const lucide = !LINE_ICONS[key] && e.icon ? resolveIcon(e.icon) : null;
        const Icon = lucide?.Component;
        const isLast = item.index === lastRow;
        return (
          <li key={e.key} style={{ display: 'flex', gap: 12 }}>
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 'none', width: 28 }}>
              <span
                style={{
                  position: 'relative',
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: theme.surface,
                  border: `1.25px solid ${e.status || e.color ? tone : hairline(theme)}`
                }}
              >
                {LINE_ICONS[key] ? (
                  <InlineGlyph icon={key} size={14} stroke={e.status || e.color ? ring : theme.ink.secondary} />
                ) : Icon ? (
                  lucide?.source === 'lucide' ? (
                    <Icon size={14} color={theme.ink.secondary} strokeWidth={1.75} />
                  ) : (
                    <Icon size={14} style={{ color: theme.ink.secondary }} />
                  )
                ) : (
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: tone }} />
                )}
                {e.status && level !== 'mark' && (
                  <span style={{ position: 'absolute', right: -4, bottom: -3, display: 'flex' }}>
                    <StatusMark level={level} color={tone} surface={theme.surface} size={11} />
                  </span>
                )}
              </span>
              {!isLast && <span style={{ flex: 1, width: 1, background: neutralInk(theme), opacity: 0.7, marginTop: 3, minHeight: 10 }} />}
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 0 : 14, paddingTop: 2 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: theme.ink.primary, lineHeight: 1.35 }}>{e.title}</div>
                {(dayHeaders && e.time ? clockText(e.time, locale) : e.timeText) && (
                  <span style={{ flex: 'none', fontSize: 11, color: theme.ink.muted, fontVariantNumeric: 'tabular-nums' }}>
                    {dayHeaders && e.time ? clockText(e.time, locale) : e.timeText}
                  </span>
                )}
              </div>
              {e.text && <div style={{ fontSize: 12, color: theme.ink.secondary, marginTop: 2, whiteSpace: 'pre-wrap' }}>{e.text}</div>}
              {e.status && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    marginTop: 5,
                    height: 20,
                    padding: '0 8px 0 6px',
                    borderRadius: 999,
                    border: `1px solid ${level === 'critical' || level === 'warning' ? tone : hairline(theme)}`,
                    fontSize: 11,
                    fontWeight: 500,
                    color: theme.ink.primary,
                    background: theme.surface
                  }}
                >
                  {level !== 'mark' ? (
                    <StatusMark level={level} color={tone} surface={theme.surface} size={10} hollow={level === 'good'} />
                  ) : (
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: tone }} />
                  )}
                  {e.statusLabel}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
