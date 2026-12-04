import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, ChevronDown } from 'lucide-react';
import type { VizTheme } from './theme';
import { PopoverSection, vizToolbarVars } from './VizToolbar';
import './vizToolbar.css';

/**
 * One time-range control for visual widgets: a button naming the range and a panel with presets (24 h, 7, 30, 90 days
 * back from `anchor`) and a custom two-date range. Works in milliseconds; the caller converts to its own dates.
 */

const DAY = 86_400_000;
export const RANGE_PRESETS = [1, 7, 30, 90] as const;

/** The preset (in days) the range equals, if any: it ends at the anchor and spans that many days (1 h tolerance). */
export function activePreset(from: number, to: number, anchor: number, presets: readonly number[] = RANGE_PRESETS): number | null {
  if (!Number.isFinite(from) || !Number.isFinite(to) || Math.abs(to - anchor) > 3_600_000) return null;
  return presets.find(days => Math.abs(to - from - days * DAY) <= 3_600_000) ?? null;
}

/** [from, to] of a preset counted back from the anchor. */
export const presetRange = (days: number, anchor: number): [number, number] => [anchor - days * DAY, anchor];

export interface RangePickerProps {
  theme: VizTheme;
  from: number;
  /** Exclusive end. */
  to: number;
  anchor: number;
  onChange: (from: number, to: number) => void;
  /** Short display of a moment, e.g. "27.07.2026". */
  formatDate: (ms: number) => string;
  /** The local calendar date of a moment, YYYY-MM-DD. */
  toInput: (ms: number) => string;
  /** Start of a local calendar date (end = start of the next day when `end`). */
  fromInput: (text: string, end?: boolean) => number | null;
  presets?: readonly number[];
  align?: 'left' | 'right';
}

export const RangePicker: React.FC<RangePickerProps> = ({
  theme,
  from,
  to,
  anchor,
  onChange,
  formatDate,
  toInput,
  fromInput,
  presets = RANGE_PRESETS,
  align = 'right'
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const ref = React.useRef<HTMLDivElement | null>(null);
  const known = Number.isFinite(from) && Number.isFinite(to) && to > from;
  const preset = known ? activePreset(from, to, anchor, presets) : null;
  useEffect(() => {
    if (!open) return;
    setDraft(known ? { from: toInput(from), to: toInput(to - 1) } : { from: '', to: '' });
    setCustom(preset === null);
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
    // the draft starts from the range shown when the panel opens
  }, [open]);

  const presetLabel = (days: number) =>
    days === 1
      ? t('visualization.range.preset24h', { defaultValue: '24 h' })
      : t('visualization.range.presetDays', { defaultValue: '{{count}} d', count: days });
  const caption =
    preset === 1
      ? t('visualization.range.last24h', { defaultValue: 'Last 24 hours' })
      : preset
        ? t('visualization.range.lastDays', { defaultValue: 'Last {{count}} days', count: preset })
        : known
          ? `${formatDate(from)} – ${formatDate(to - 1)}`
          : t('visualization.range.any', { defaultValue: 'Any time' });
  const start = fromInput(draft.from);
  const end = fromInput(draft.to, true);
  const valid = start !== null && end !== null && end > start;
  const label = t('visualization.range.label', { defaultValue: 'Time range' });

  return (
    <div ref={ref} className="apb-vtb__pop-anchor" style={vizToolbarVars(theme)} data-range-picker="">
      <button
        type="button"
        className="apb-vtb__range"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        aria-label={`${label}: ${caption}`}
        onClick={() => setOpen(v => !v)}
      >
        <CalendarRange size={14} aria-hidden />
        <span data-range-caption="">{caption}</span>
        <ChevronDown size={13} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label={label} className={`apb-vtb__pop apb-vtb__pop--${align} apb-vtb__pop--below`} style={{ width: 264 }}>
          <PopoverSection title={label}>
            <div className="apb-vtb__presets">
              {presets.map(days => (
                <button
                  key={days}
                  type="button"
                  className="apb-vtb__preset"
                  aria-pressed={!custom && preset === days}
                  data-range-preset={days}
                  onClick={() => {
                    const [a, b] = presetRange(days, anchor);
                    onChange(a, b);
                    setOpen(false);
                  }}
                >
                  {presetLabel(days)}
                </button>
              ))}
              <button type="button" className="apb-vtb__preset" aria-pressed={custom} data-range-preset="custom" onClick={() => setCustom(true)}>
                {t('visualization.range.custom', { defaultValue: 'Custom' })}
              </button>
            </div>
          </PopoverSection>
          {custom && (
            <PopoverSection title={t('visualization.range.customTitle', { defaultValue: 'Own range' })}>
              <div className="apb-vtb__dates">
                <label>
                  {t('visualization.range.from', { defaultValue: 'From' })}
                  <input type="date" value={draft.from} onChange={event => setDraft(d => ({ ...d, from: event.target.value }))} />
                </label>
                <label>
                  {t('visualization.range.until', { defaultValue: 'Until' })}
                  <input type="date" value={draft.to} onChange={event => setDraft(d => ({ ...d, to: event.target.value }))} />
                </label>
              </div>
              <button
                type="button"
                className="apb-vtb__apply"
                disabled={!valid}
                onClick={() => {
                  if (valid) {
                    onChange(start!, end!);
                    setOpen(false);
                  }
                }}
              >
                {t('visualization.range.apply', { defaultValue: 'Apply' })}
              </button>
            </PopoverSection>
          )}
        </div>
      )}
    </div>
  );
};
