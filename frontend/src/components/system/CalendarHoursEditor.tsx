import React from 'react';
import { useTranslation } from 'react-i18next';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

export interface CalendarHours {
  timeZone?: string | null;
  workingHours?: Record<string, string[]> | null;
}

interface CalendarHoursEditorProps {
  value: CalendarHours;
  onChange: (next: CalendarHours) => void;
}

const text = (spans?: string[]) => (spans || []).join(', ');
const spans = (value: string) => value.split(',').map(s => s.trim()).filter(Boolean);

/**
 * Time zone and working hours of a business calendar, one line per weekday such as "09:00-12:00, 13:00-18:00".
 * A day left empty works all day; the server checks the hours when the calendar is saved.
 */
export const CalendarHoursEditor: React.FC<CalendarHoursEditorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const hours = value.workingHours || {};
  const setDay = (day: string, line: string) => {
    const next = { ...hours };
    if (line.trim()) next[day] = spans(line);
    else delete next[day];
    onChange({ ...value, workingHours: Object.keys(next).length ? next : null });
  };
  return (
    <>
      <label className="cx-field">
        <span className="cx-field__label">{t('businessCalendars.timeZone', { defaultValue: 'Time zone' })}</span>
        <input className="cx-input w-full" value={value.timeZone || ''} placeholder="Europe/Zurich"
          onChange={e => onChange({ ...value, timeZone: e.target.value || null })} />
      </label>
      <div className="cx-field">
        <span className="cx-field__label">{t('businessCalendars.hours', { defaultValue: 'Working hours' })}</span>
        <span className="cx-muted" style={{ fontSize: '12px' }}>
          {t('businessCalendars.hoursHint', { defaultValue: 'e.g. 09:00-12:00, 13:00-18:00; empty = the whole day' })}
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', alignItems: 'center' }}>
          {DAYS.map(day => (
            <React.Fragment key={day}>
              <span className="cx-muted" style={{ fontSize: '12px' }}>{t(`businessCalendars.day.${day}`, { defaultValue: day.charAt(0) + day.slice(1).toLowerCase() })}</span>
              <input className="cx-input" aria-label={t(`businessCalendars.day.${day}`, { defaultValue: day.charAt(0) + day.slice(1).toLowerCase() })}
                value={text(hours[day])} placeholder="09:00-17:00" onChange={e => setDay(day, e.target.value)} />
            </React.Fragment>
          ))}
        </div>
      </div>
    </>
  );
};
