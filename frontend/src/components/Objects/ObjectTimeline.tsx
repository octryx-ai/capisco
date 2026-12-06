import React from 'react';
import { useTranslation } from 'react-i18next';
import { uiLocale } from '../../utils/intlLocale';
import type { TimelineEntry } from './objectTypes';

/** Entries grouped by their local day, newest first; entries without a readable time go last. */
export const timelineDays = (entries: TimelineEntry[]): { day: string; label: string; entries: TimelineEntry[] }[] => {
  const groups = new Map<string, TimelineEntry[]>();
  for (const entry of entries) {
    const date = new Date(typeof entry.time === 'number' ? entry.time : String(entry.time));
    const day = Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    groups.set(day, [...(groups.get(day) || []), entry]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : b.localeCompare(a)))
    .map(([day, list]) => ({
      day,
      label: day ? new Date(`${day}T00:00:00`).toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '–',
      entries: list
    }));
};

const timeOfDay = (value: unknown): string => {
  const date = new Date(typeof value === 'number' ? value : String(value));
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' });
};

/** The object's time events by day, newest first. */
export const ObjectTimeline: React.FC<{ entries: TimelineEntry[] }> = ({ entries }) => {
  const { t } = useTranslation();
  return (
    <section className="obj-card obj-card--timeline" aria-label={t('objects.timeline', { defaultValue: 'Timeline' })}>
      <h2 className="obj-card__title">
        {t('objects.timeline', { defaultValue: 'Timeline' })}
        <span className="obj-count">{entries.length}</span>
      </h2>
      {entries.length === 0 && <p className="obj-muted">{t('objects.timelineEmpty', { defaultValue: 'No events.' })}</p>}
      {timelineDays(entries).map(group => (
        <div key={group.day || 'unknown'} className="obj-day">
          <h3 className="obj-day__label">{group.label}</h3>
          <ol className="obj-timeline">
            {group.entries.map((entry, index) => (
              <li key={`${entry.event}-${index}`}>
                <time>{timeOfDay(entry.time)}</time>
                <span className="obj-timeline__what">{entry.title === null || entry.title === undefined ? entry.name : String(entry.title)}</span>
                <span className="obj-muted">{entry.name}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
};
