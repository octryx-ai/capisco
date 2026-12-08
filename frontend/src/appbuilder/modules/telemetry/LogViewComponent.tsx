import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, RefreshCw } from 'lucide-react';
import type { ComponentRenderProps } from '../registry';
import { parseNodeActions } from '../graph/graphNodeActions';
import { resolveI18n, substituteVars } from '../../utils/textResolve';
import { LogFacetPanel } from './LogFacetPanel';
import { LogHistogram } from './LogHistogram';
import { LogLine, type LogRow } from './LogLine';
import { fieldLabel, RANGES } from './logModel';
import { useLogView } from './useLogView';
import './telemetry.css';

const fields = (text: unknown): string[] => String(text || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Filters the view starts with, as JSON field -> values; anything else is ignored. */
const startFilters = (text: unknown): Record<string, string[]> => {
  try {
    const raw = JSON.parse(String(text || '{}'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(String)]));
  } catch {
    return {};
  }
};

/** Search, filter and read the log lines of a telemetry source; a line opens its fields, context, trace and actions. */
export const LogViewComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const facetFields = useMemo(() => fields(p.facetFields ?? 'severity,service,host'), [p.facetFields]);
  const actions = useMemo(() => parseNodeActions(p.lineActions), [p.lineActions]);
  const v = useLogView({
    queryName: p.queryName, facetFields, defaultRange: String(p.defaultRange || '-1h'),
    limit: Math.min(5000, Number(p.limit) || 300), liveSeconds: Number(p.liveSeconds) || 5,
    initialQuery: substituteVars(String(p.initialSearch || ''), null), initialTraceId: substituteVars(String(p.traceId || ''), null),
    initialFilters: startFilters(p.initialFilters)
  });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [context, setContext] = useState<{ key: string; rows: LogRow[] } | null>(null);
  const title = component.content ? resolveI18n(String(component.content)) : '';
  const traceHref = (row: LogRow) => (p.traceLink && row.trace_id
    ? String(p.traceLink).replace('{trace_id}', encodeURIComponent(row.trace_id)) : null);

  if (!v.ready) {
    return editMode ? (
      <p className="apb-tel-status" style={{ padding: 8 }}>
        {t('widget.telemetry.chooseLogs', { defaultValue: 'Choose a page query of the provider telemetry.logs.' })}
      </p>
    ) : null;
  }
  const chips = [
    ...Object.entries(v.include).flatMap(([f, vals]) => vals.map((val) => ({ f, val, not: false }))),
    ...Object.entries(v.exclude).flatMap(([f, vals]) => vals.map((val) => ({ f, val, not: true })))
  ];
  const rangeKey = typeof v.range === 'string' ? v.range : 'custom';
  return (
    <section className="apb-tel" aria-label={title || t('widget.telemetry.logs', { defaultValue: 'Logs' })}>
      {title && <h3 className="apb-tel-title">{title}</h3>}
      <div className="apb-tel-bar">
        <input className="apb-tel-search" type="search" value={v.search} onChange={(e) => v.setSearch(e.target.value)}
          placeholder={t('widget.telemetry.search', { defaultValue: 'Search the messages' })}
          aria-label={t('widget.telemetry.search', { defaultValue: 'Search the messages' })} />
        <select className="apb-tel-select" value={rangeKey} onChange={(e) => v.setRange(e.target.value)}
          aria-label={t('widget.telemetry.range', { defaultValue: 'Time range' })}>
          {RANGES.map((r) => <option key={r.key} value={r.key}>{t(`widget.telemetry.range${r.key}`, { defaultValue: r.label })}</option>)}
          {rangeKey === 'custom' && <option value="custom">{t('widget.telemetry.rangeCustom', { defaultValue: 'Selected range' })}</option>}
        </select>
        <button type="button" className={`apb-tel-btn${v.live ? ' is-on' : ''}`} onClick={() => v.setLive(!v.live)}
          disabled={typeof v.range !== 'string'} aria-pressed={v.live}
          title={t('widget.telemetry.liveHint', { defaultValue: 'Reload every few seconds' })}>
          {v.live ? <><span className="apb-tel-live-dot" />
            <Pause size={13} /> {t('widget.telemetry.pause', { defaultValue: 'Pause' })}</>
            : <><Play size={13} /> {t('widget.telemetry.live', { defaultValue: 'Live' })}</>}
        </button>
        <button type="button" className="apb-tel-btn" onClick={() => void v.reload()} aria-label={t('widget.telemetry.reload', { defaultValue: 'Reload' })}>
          <RefreshCw size={13} />
        </button>
      </div>
      {(chips.length > 0 || v.traceId) && (
        <div className="apb-tel-chips">
          {v.traceId && (
            <span className="apb-tel-chip">trace = {v.traceId}
              <button type="button" aria-label={t('widget.telemetry.removeFilter', { defaultValue: 'Remove filter' })} onClick={() => v.setTraceId('')}>×</button>
            </span>
          )}
          {chips.map((c) => (
            <span key={`${c.not}-${c.f}-${c.val}`} className={`apb-tel-chip${c.not ? ' is-not' : ''}`}>
              {fieldLabel(c.f)} = {c.val || '(empty)'}
              <button type="button" aria-label={t('widget.telemetry.removeFilter', { defaultValue: 'Remove filter' })}
                onClick={() => v.filter(c.f, c.val, c.not)}>×</button>
            </span>
          ))}
          <button type="button" className="apb-tel-btn" onClick={v.clearFilters}>{t('widget.telemetry.clear', { defaultValue: 'Clear filters' })}</button>
        </div>
      )}
      {v.error && <div className="apb-tel-error" role="alert">{v.error}</div>}
      <div className={`apb-tel-body${facetFields.length ? '' : ' no-facets'}`}>
        {facetFields.length > 0 && (
          <LogFacetPanel facets={v.facets} include={v.include} exclude={v.exclude}
            onInclude={(f, val) => v.filter(f, val, false)} onExclude={(f, val) => v.filter(f, val, true)} />
        )}
        <div className="apb-tel-main">
          <LogHistogram bars={v.bars} from={v.win.from} to={v.win.to} stepMs={v.stepMs}
            onRange={(from, to) => { v.setLive(false); v.setRange({ from, to }); }}
            label={t('widget.telemetry.volume', { defaultValue: 'Log lines over time; drag to narrow the range' })} />
          <div className="apb-tel-status" aria-live="polite">
            {v.loading ? t('widget.telemetry.loading', { defaultValue: 'Loading…' })
              : t('widget.telemetry.shown', { defaultValue: '{{count}} lines', count: v.lines.length })
                + (v.more ? ' · ' + t('widget.telemetry.more', { defaultValue: 'more match: narrow the search' }) : '')}
          </div>
          <div className="apb-tel-lines">
            {v.lines.map((row, i) => {
              const key = `${row.time}-${row.span_id || ''}-${i}`;
              return (
                <LogLine key={key} id={`${component.id}-${i}`} row={row} search={v.search} open={openKey === key}
                  onToggle={() => { setOpenKey(openKey === key ? null : key); setContext(null); }}
                  onFilter={(f, val, out) => v.filter(f, val, out)}
                  onContext={async () => setContext({ key, rows: await v.context(row) })}
                  traceHref={traceHref(row)} actions={editMode ? [] : actions}>
                  {context?.key === key && (
                    <div className="apb-tel-context">
                      {context.rows.map((c, j) => (
                        <LogLine key={j} id={`${component.id}-${i}-ctx-${j}`} row={c} search="" open={false}
                          anchor={c.time === row.time && c.body === row.body} onToggle={() => undefined} />
                      ))}
                    </div>
                  )}
                </LogLine>
              );
            })}
            {!v.loading && v.lines.length === 0 && !v.error && (
              <p className="apb-tel-status" style={{ padding: 8 }}>{t('widget.telemetry.noLines', { defaultValue: 'No log lines match.' })}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
