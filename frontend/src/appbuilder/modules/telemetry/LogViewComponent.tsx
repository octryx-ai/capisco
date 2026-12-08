import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { parseNodeActions } from '../graph/graphNodeActions';
import { resolveI18n, substituteVars } from '../../utils/textResolve';
import { LogFacetPanel } from './LogFacetPanel';
import { LogHistogram } from './LogHistogram';
import { LogTable } from './LogTable';
import { LogDetail } from './LogDetail';
import { QueryBar } from './QueryBar';
import { PanelHead } from './PanelHead';
import { useWidth } from './TimeSeriesChart';
import { useLogView } from './useLogView';
import './telemetry.css';

const fields = (text: unknown): string[] => String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
const KNOWN = ['severity', 'service', 'host', 'trace', 'duration'];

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

/**
 * Search and read the log lines of a telemetry source: one search line, volume over time, facets, a table with
 * chosen columns and a side window per line with its fields, context, trace and actions.
 */
export const LogViewComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const facetFields = useMemo(() => fields(p.facetFields ?? 'severity,service,host'), [p.facetFields]);
  const actions = useMemo(() => parseNodeActions(p.lineActions), [p.lineActions]);
  const [box, width] = useWidth();
  // page parameters set later (a selected row, a button's result) are part of the start search: render again
  const [, setParamsVersion] = useState(0);
  useEffect(() => {
    const onParam = () => setParamsVersion(v => v + 1);
    document.addEventListener('page-param-changed', onParam);
    return () => document.removeEventListener('page-param-changed', onParam);
  }, []);
  const v = useLogView({
    queryName: p.queryName, facetFields, defaultRange: String(p.defaultRange || '-1h'),
    limit: Math.min(5000, Number(p.limit) || 300), liveSeconds: Number(p.liveSeconds) || 5,
    initialQuery: substituteVars(String(p.initialSearch || ''), null), initialTraceId: substituteVars(String(p.traceId || ''), null),
    initialFilters: startFilters(p.initialFilters), width
  });
  const [columns, setColumns] = useState<string[]>(() => fields(p.columns));
  const [selected, setSelected] = useState<number | null>(null);
  const title = component.content ? resolveI18n(String(component.content)) : '';
  const traceHref = (row: { trace_id?: string }) => (p.traceLink && row.trace_id
    ? String(p.traceLink).replace('{trace_id}', encodeURIComponent(row.trace_id)) : null);
  const step = useCallback((d: number) => setSelected((s) => (s === null ? null : Math.max(0, Math.min(v.lines.length - 1, s + d)))), [v.lines.length]);
  const close = useCallback(() => setSelected(null), []);
  const valuesOf = useCallback((field: string) => v.facets.find((f) => f.field === field)?.values || [], [v.facets]);

  if (!v.ready) {
    return editMode ? (
      <p className="apb-tel-status" style={{ padding: 8 }}>
        {t('widget.telemetry.chooseLogs', { defaultValue: 'Choose a page query of the provider telemetry.logs.' })}
      </p>
    ) : null;
  }
  const row = selected !== null ? v.lines[selected] : null;
  const showFacets = facetFields.length > 0 && p.showFacets !== false;
  return (
    <section ref={box} className="apb-tel apb-tel-panel apb-tel-logs" aria-label={title || t('widget.telemetry.logs', { defaultValue: 'Logs' })}>
      <PanelHead title={title} tw={v.tw} loading={v.loading} onReload={v.reload} />
      <QueryBar value={v.query} onSubmit={(q) => { setSelected(null); v.setQuery(q); }} valuesOf={valuesOf}
        fields={[...new Set([...KNOWN, ...facetFields])]}
        placeholder={t('widget.telemetry.queryPlaceholder', { defaultValue: 'service:payment severity:ERROR "timed out"' })} />
      {v.error && <div className="apb-tel-error" role="alert">{v.error}</div>}
      {p.showHistogram !== false && (
        <LogHistogram id={`${component.id}-hist`} bars={v.bars} from={v.win.from} to={v.win.to} stepMs={v.stepMs}
          onRange={editMode ? undefined : v.tw.zoom} label={t('widget.telemetry.volume', { defaultValue: 'Log lines over time; drag to narrow the range' })} />
      )}
      <div className="apb-tel-status" aria-live="polite">
        {t('widget.telemetry.shown', { defaultValue: '{{count}} lines', count: v.lines.length })}
        {v.more ? ` · ${t('widget.telemetry.more', { defaultValue: 'more match: narrow the search' })}` : ''}
      </div>
      <div className={`apb-tel-body${showFacets ? '' : ' no-facets'}`}>
        {showFacets && <LogFacetPanel facets={v.facets} include={v.parsed.include} exclude={v.parsed.exclude} onToggle={v.toggle} />}
        <div className="apb-tel-main">
          <LogTable rows={v.lines} columns={columns} search={v.parsed.text} selected={selected}
            onSelect={(i) => setSelected(selected === i ? null : i)} onRemoveColumn={(c) => setColumns(columns.filter((x) => x !== c))} />
          {!v.loading && v.lines.length === 0 && !v.error && (
            <p className="apb-tel-empty">{t('widget.telemetry.noLines', { defaultValue: 'No log lines match.' })}</p>
          )}
          {row && (
            <LogDetail id={`${component.id}-${selected}`} row={row} position={`${selected! + 1} / ${v.lines.length}`} onClose={close} onStep={step}
              onToggle={(f, val, out) => { setSelected(null); v.toggle(f, val, out); }}
              onAddColumn={(f) => setColumns(columns.includes(f) || ['severity', 'service'].includes(f) ? columns : [...columns, f])}
              context={v.context} traceQueryName={p.traceQueryName || undefined} traceHref={traceHref(row)} actions={editMode ? [] : actions} />
          )}
        </div>
      </div>
    </section>
  );
};
