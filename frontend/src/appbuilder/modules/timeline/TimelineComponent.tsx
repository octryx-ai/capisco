import { FormattedTimelineText } from './FormattedTimelineText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import { recordDate } from '../recordtimeline/recordDate';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { TimelineOutline, OutlineEntry } from './TimelineOutline';
import { outlineTime } from './outlineModel';
import { TL_FONT } from '../eventtimeline/look/tokens';
import { dateLocale } from '../../../utils/intlLocale';

/**
 * Timeline widget: shows records chronologically as a list of events. Data access: Path 1:
 * properties.queryName -> named page query (preferred) Path 2: component.dataset + properties.query -> a
 * call of its own, reloaded on row-selected / appbuilder-filters-changed / appbuilder-data-changed Fields:
 * timeField (point in time), titleField, textField (description), colorField (colour per entry), iconField
 * (icon spec per entry).
 */

const t = i18next.t.bind(i18next);

const SAMPLE_ROWS = [
  { ts: '2026-07-28T09:15:00Z', title: 'Order created', text: '1,250.00 EUR - Online', color: '#2f5ba8', icon: 'ShoppingCart' },
  { ts: '2026-07-28T09:15:04Z', title: 'Stock check flagged', text: '2 items on back order', color: '#a2670f', icon: 'AlertTriangle' },
  { ts: '2026-07-28T09:15:05Z', title: 'Decision: Confirm', text: 'Confirmation requested', color: '#1c7a52', icon: 'ShieldCheck' }
];

const formatTime = (value: any, mode: string): string => {
  if (value === null || value === undefined || value === '') return '';
  if (mode === 'raw') return String(value);
  const d = new Date(typeof value === 'number' ? value : String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  if (mode === 'date') return d.toLocaleDateString();
  if (mode === 'time') return d.toLocaleTimeString();
  return d.toLocaleString();
};

const timeValue = (value: any): number => {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
};

export const TimelineComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { i18n } = useTranslation();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const limit = (() => {
    const n = parseInt(props.dataLimit || '100', 10);
    return Number.isNaN(n) || n <= 0 ? 100 : n;
  })();

  // Path 1
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // Path 2
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [ownLoading, setOwnLoading] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed) return;
      if (!datasetId || !ownQuery) {
        setOwnRows([]);
        return;
      }
      const listenSource = props.listenTo || 'capiscoSelectedRow';
      const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setOwnLoading(true);
        setOwnError(null);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true) },
          body: JSON.stringify({ query: resolved, limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setOwnRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setOwnError(
          t('widget.timeline.loadFailed', { defaultValue: 'The timeline data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err))
        );
        setOwnRows([]);
      } finally {
        setOwnLoading(false);
      }
    },
    [useNamed, datasetId, ownQuery, limit, props.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

  useEffect(() => {
    if (useNamed) return;
    const soft = () => loadOwn(false);
    const hard = () => loadOwn(true);
    document.addEventListener('row-selected', soft);
    document.addEventListener('appbuilder-filters-changed', hard);
    document.addEventListener('appbuilder-data-changed', hard);
    return () => {
      document.removeEventListener('row-selected', soft);
      document.removeEventListener('appbuilder-filters-changed', hard);
      document.removeEventListener('appbuilder-data-changed', hard);
    };
  }, [useNamed, loadOwn]);

  const rawRows = useNamed ? pageQuery.data : ownRows;
  const loading = useNamed ? pageQuery.loading : ownLoading;
  const error = useNamed ? pageQuery.error : ownError;

  const timeField: string = props.timeField || '';
  const titleField: string = props.titleField || '';
  const textField: string = props.textField || '';
  const textFields = useMemo(() => {
    try {
      const fields = JSON.parse(props.textFields || '[]');
      return Array.isArray(fields) ? fields.filter(f => f && typeof f.field === 'string').slice(0, 8) : [];
    } catch {
      return [];
    }
  }, [props.textFields]);
  const colorField: string = props.colorField || '';
  const iconField: string = props.iconField || '';
  const sortOrder: string = props.sortOrder || 'desc';
  const timeFormat: string = props.timeFormat || 'datetime';
  const defaultColor = props.defaultColor || 'var(--cs-accent)';
  const outline = String(props.timelineStyle || '').toLowerCase() === 'outline';
  const statusField: string = props.statusField || '';

  const rows = useMemo(() => {
    const base = rawRows.length > 0 ? rawRows : editMode ? SAMPLE_ROWS : [];
    const effTime = timeField || (base.length > 0 ? Object.keys(base[0])[0] : '');
    const sorted = [...base].sort((a, b) => {
      const av = timeValue(a[effTime]);
      const bv = timeValue(b[effTime]);
      return sortOrder === 'asc' ? av - bv : bv - av;
    });
    return sorted.slice(0, limit);
  }, [rawRows, editMode, timeField, sortOrder, limit]);

  const truncated = rawRows.length > limit || (useNamed && pageQuery.truncated);
  const effTimeField = timeField || (rows.length > 0 ? Object.keys(rows[0])[0] : '');
  const title = resolveI18n(component.content, t);
  const emptyText = resolveI18n(props.emptyText, t) || t('widget.timeline.noEvents', { defaultValue: 'No events' });

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        overflow: 'hidden'
      }}
    >
      {title && (
        <div
          style={{
            fontSize: outline ? '16px' : '14px',
            fontWeight: 600,
            color: outline ? 'var(--apb-heading, #16181d)' : 'var(--apb-text, #4a5058)',
            padding: outline ? '10px 14px' : '8px 12px',
            borderBottom: '1px solid var(--apb-border, #e8e9ec)',
            flexShrink: 0,
            fontFamily: outline ? TL_FONT : undefined
          }}
        >
          {title}
        </div>
      )}
      {error && <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}
      {loading && !error && (
        <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('widget.loadingData', { defaultValue: 'Loading data...' })}
        </div>
      )}
      {!loading && !error && rows.length === 0 && <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{emptyText}</div>}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: rows.length > 0 ? '10px 12px' : 0 }}>
        {outline ? (
          <TimelineOutline
            locale={dateLocale(i18n?.language)}
            dayHeaders={timeFormat === 'datetime' || timeFormat === 'date'}
            entries={rows.map((row, index): OutlineEntry => {
              const entryTitle = titleField ? (titleField.includes('${') ? resolveAll(titleField, row) : String(row[titleField] ?? '')) : '';
              const entryText = textField ? (textField.includes('${') ? resolveAll(textField, row) : String(row[textField] ?? '')) : '';
              const status = statusField ? String(row[statusField] ?? '') : '';
              return {
                key: index,
                time: outlineTime(row[effTimeField], props.timeZone || undefined),
                timeText:
                  props.timeZone && timeFormat === 'datetime'
                    ? recordDate(row[effTimeField], i18n.language, props.timeZone, props.includeYear === 'true')
                    : formatTime(row[effTimeField], timeFormat),
                title: entryTitle ? resolveI18n(entryTitle, t) : '',
                text: textFields.length > 0 ? <FormattedTimelineText row={row} fields={textFields} /> : entryText ? resolveI18n(entryText, t) : '',
                icon: iconField ? String(row[iconField] ?? '') : '',
                color: colorField && row[colorField] ? String(row[colorField]) : '',
                status,
                statusLabel: status ? resolveI18n(status, t) : ''
              };
            })}
          />
        ) : (
          <>
            {rows.map((row, index) => {
              const color = colorField && row[colorField] ? String(row[colorField]) : defaultColor;
              const iconSpec = iconField ? String(row[iconField] ?? '') : '';
              const resolvedIcon = iconSpec ? resolveIcon(iconSpec) : { Component: null, source: 'none' as const };
              const entryTitle = titleField ? (titleField.includes('${') ? resolveAll(titleField, row) : String(row[titleField] ?? '')) : '';
              const entryText = textField ? (textField.includes('${') ? resolveAll(textField, row) : String(row[textField] ?? '')) : '';
              const timeText =
                props.timeZone && timeFormat === 'datetime'
                  ? recordDate(row[effTimeField], i18n.language, props.timeZone, props.includeYear === 'true')
                  : formatTime(row[effTimeField], timeFormat);
              const isLast = index === rows.length - 1;
              const Icon = resolvedIcon.Component;
              return (
                <div key={index} style={{ display: 'flex', gap: '10px' }}>
                  {/* Marker and connector line */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: '20px' }}>
                    <div
                      style={{
                        width: Icon ? '20px' : '10px',
                        height: Icon ? '20px' : '10px',
                        borderRadius: '50%',
                        backgroundColor: Icon ? 'transparent' : color,
                        border: Icon ? 'none' : `2px solid ${color}`,
                        marginTop: '3px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {Icon && (resolvedIcon.source === 'lucide' ? <Icon size={16} style={{ color }} /> : <Icon size={16} style={{ color }} />)}
                    </div>
                    {!isLast && <div style={{ flex: 1, width: '2px', backgroundColor: 'var(--apb-border, #e8e9ec)', marginTop: '2px' }} />}
                  </div>
                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 0 : '14px' }}>
                    {timeText && <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{timeText}</div>}
                    {entryTitle && (
                      <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--apb-heading, #16181d)', marginTop: '1px' }}>
                        {resolveI18n(entryTitle, t)}
                      </div>
                    )}
                    {(entryText || textFields.length > 0) && (
                      <div style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', marginTop: '2px', whiteSpace: 'pre-wrap' }}>
                        {textFields.length > 0 ? <FormattedTimelineText row={row} fields={textFields} /> : resolveI18n(entryText, t)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
        {truncated && (
          <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', paddingTop: '4px' }}>
            {t('widget.eventsLimited', {
              defaultValue: 'Display limited to {{shown}} events ({{all}} delivered)',
              shown: limit,
              all: rawRows.length
            })}
          </div>
        )}
      </div>
    </div>
  );
};
