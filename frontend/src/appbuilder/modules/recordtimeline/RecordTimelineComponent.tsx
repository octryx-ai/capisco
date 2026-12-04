import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { RecordFrame } from '../RecordFrame';
import { recordDate } from './recordDate';
import { resolveI18n } from '../../utils/textResolve';
import './recordTimelineOutline.css';

/** Outline look: recorded = accent disc with a tick, planned = dashed ring (shape, not only colour). */
const MilestoneMark = ({ planned }: { planned?: boolean }) =>
  planned ? (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7.5" fill="var(--apb-surface,#fff)" stroke="var(--tl-accent,#2f5ba8)" strokeWidth="1.4" strokeDasharray="2.6 2.2" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="8" fill="var(--tl-accent,#2f5ba8)" />
      <path d="M5.4 9.2 7.8 11.6 12.6 6.7" fill="none" stroke="var(--apb-surface,#fff)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
export interface Milestone {
  field: string;
  label: string;
  planned?: boolean;
}
export function milestoneTime(value: unknown, sourceTimeZone?: string): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const s = String(value).trim();
  const number = /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
  let time = number === null ? Date.parse(s) : Math.abs(number) < 10000000000 ? number * 1000 : number;
  if (sourceTimeZone && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)) {
    const wall = Date.parse(s.replace(' ', 'T') + 'Z');
    time = wall;
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: sourceTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    // Resolve the source-zone offset without depending on browser time zone.
    for (let i = 0; i < 3 && Number.isFinite(time); i++) {
      const parts = Object.fromEntries(formatter.formatToParts(time).map(p => [p.type, p.value]));
      const displayed = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
      );
      const delta = wall - displayed;
      if (Math.abs(delta) < 1000) break;
      time += delta;
    }
  }
  return Number.isFinite(time) && Number.isFinite(new Date(time).getTime()) ? time : null;
}
export function recordMilestones(raw: unknown, row: Record<string, unknown>, sourceTimeZone?: string) {
  const fields = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(fields) || fields.length > 12) throw new Error('Configure up to twelve date fields.');
  return fields
    .map((m: Milestone) => {
      if (!m || typeof m.field !== 'string') throw new Error('Each milestone needs a date field.');
      return { ...m, time: milestoneTime(row[m.field], sourceTimeZone) };
    })
    .filter(m => m.time !== null)
    .sort((a, b) => (a.time as number) - (b.time as number));
}
const sample = { created: '2026-10-08T07:14:00Z', updated: '2026-10-09T13:10:00Z', due: '2026-10-11T07:00:00Z' };
export function RecordTimelineComponent({ component, editMode }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  const data = useRecordSource(component, editMode, sample);
  const p = component.properties || {};
  // timelineStyle 'outline' = the shared timeline look; empty keeps the classic presentation
  const outline = String(p.timelineStyle || '').toLowerCase() === 'outline';
  const result = useMemo(() => {
    try {
      if (p.timeZone) new Intl.DateTimeFormat(undefined, { timeZone: p.timeZone }).format(new Date());
      return { items: recordMilestones(p.milestones || '[]', data.row || {}, p.timeZone), error: null };
    } catch {
      return {
        items: [],
        error: t('workbench.milestonesInvalid', {
          defaultValue: 'Enter a JSON list of date fields, labels and optional planned flags. The time zone must be valid.'
        })
      };
    }
  }, [p.milestones, p.timeZone, data.row, t]);
  return (
    <RecordFrame
      headerActions={
        outline ? (
          <div className="apb-milestone-legend apb-milestone-legend--outline">
            <span>
              <MilestoneMark />
              {t('workbench.recorded', { defaultValue: 'Recorded' })}
            </span>
            <span>
              <MilestoneMark planned />
              {t('workbench.planned', { defaultValue: 'Planned' })}
            </span>
          </div>
        ) : (
          <div className="apb-milestone-legend">
            <span>
              <i className="apb-legend-recorded" aria-hidden="true" />
              {t('workbench.recorded', { defaultValue: 'Recorded' })}
            </span>
            <span className="apb-planned-label">
              <i className="apb-legend-planned" aria-hidden="true" />
              {t('workbench.planned', { defaultValue: 'Planned' })}
            </span>
          </div>
        )
      }
      compact={p.density === 'compact'}
      title={component.content}
      loading={data.loading}
      error={data.error || result.error}
      empty={!data.row || !result.items.length}
      emptyText={data.emptyText}
      sample={data.sample}
    >
      <ol className={outline ? 'apb-milestones apb-milestones--outline' : 'apb-milestones'}>
        {result.items.map((m, i) => (
          <li key={m.field} className={m.planned ? 'is-planned' : ''}>
            <span className="apb-milestone-marker">{outline && <MilestoneMark planned={m.planned} />}</span>
            <time dateTime={new Date(m.time as number).toISOString()}>
              {recordDate(data.row?.[m.field], i18n?.resolvedLanguage || i18n?.language || 'en', p.timeZone)}
            </time>
            <span>{resolveI18n(m.label || m.field, t)}</span>
            {i < result.items.length - 1 && <span className="apb-milestone-line" />}
          </li>
        ))}
      </ol>
    </RecordFrame>
  );
}
