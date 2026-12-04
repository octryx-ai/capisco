import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, ChevronDown } from 'lucide-react';
import type { HeaderTime } from './model';
import { DEFAULT_ZONE, boundsOf, customAround, customOf, customToken, rangesOf } from './model';
import { parseWall, instantOf } from './zone';
import { rangeText } from './labels';

interface Props {
  time: HeaderTime;
  value: string;
  onChange: (token: string) => void;
  locale: string;
}

/**
 * The page time range: a button with the current range opening quick ranges and, unless switched off, a custom from-to
 * (applied with its own button). Escape or an outside click closes the panel and returns focus to the button.
 */
export const TimeRangePicker: React.FC<Props> = ({ time, value, onChange, locale }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => customOf(value) || customAround(time, value));
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const ranges = rangesOf(time);
  const custom = time.custom !== false;
  const label = t('pageFilters.time.label', { defaultValue: 'Time range' });

  useEffect(() => {
    if (!open) return undefined;
    setDraft(customOf(value) || customAround(time, value));
    const outside = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"], .apb-pf-quick button')?.focus());
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (token: string) => {
    onChange(token);
    close();
  };
  const zone = time.timeZone || DEFAULT_ZONE;
  const from = parseWall(draft.from),
    to = parseWall(draft.to);
  const invalid = !from || !to || instantOf(to, zone) <= instantOf(from, zone);
  const bounds = boundsOf(value, zone);
  const title = bounds
    ? `${new Date(bounds.from).toLocaleString(locale, { timeZone: zone })} – ${new Date(bounds.to).toLocaleString(locale, { timeZone: zone })}`
    : undefined;

  return (
    <div
      className="apb-pf-time"
      ref={root}
      onKeyDown={e => {
        if (e.key === 'Escape' && open) {
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="apb-pf-control apb-pf-time__button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${rangeText(t, value, locale)}`}
        title={title}
        onClick={() => setOpen(o => !o)}
      >
        <CalendarRange size={14} aria-hidden="true" />
        <span className="apb-pf-time__text">{rangeText(t, value, locale)}</span>
        <ChevronDown size={14} aria-hidden="true" className="apb-pf-chevron" />
      </button>
      {open && (
        <div className="apb-pf-panel" role="dialog" aria-label={label}>
          <div className="apb-pf-quick" role="group" aria-label={t('pageFilters.time.quick', { defaultValue: 'Quick ranges' })}>
            <span className="apb-pf-panel__title">{t('pageFilters.time.quick', { defaultValue: 'Quick ranges' })}</span>
            {ranges.map(r => (
              <button key={r} type="button" aria-pressed={r === value} onClick={() => pick(r)}>
                {rangeText(t, r, locale)}
              </button>
            ))}
          </div>
          {custom && (
            <form
              className="apb-pf-custom"
              onSubmit={e => {
                e.preventDefault();
                if (!invalid) pick(customToken(draft));
              }}
            >
              <span className="apb-pf-panel__title">{t('pageFilters.time.custom', { defaultValue: 'Custom range' })}</span>
              <label>
                {t('pageFilters.time.from', { defaultValue: 'From' })}
                <input type="datetime-local" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} />
              </label>
              <label>
                {t('pageFilters.time.to', { defaultValue: 'To' })}
                <input type="datetime-local" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} />
              </label>
              {invalid && (
                <span className="apb-pf-custom__error" role="alert">
                  {t('pageFilters.time.invalid', { defaultValue: 'The end must lie after the start.' })}
                </span>
              )}
              <span className="apb-pf-custom__zone">{t('pageFilters.time.zone', { defaultValue: 'Times in {{zone}}', zone })}</span>
              <button type="submit" className="apb-pf-apply" disabled={invalid}>
                {t('pageFilters.time.applyCustom', { defaultValue: 'Show range' })}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default TimeRangePicker;
