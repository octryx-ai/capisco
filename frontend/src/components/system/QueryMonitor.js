import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, Clock, Info, RefreshCw, X, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageHeader } from '../ui';
import '../ui/capisco-data.css';
import '../ui/capisco-forms.css';
import '../ui/capisco-dialog.css';
import { duration } from './queryMonitor/queryMonitorCells';
import RunningQueriesTable from './queryMonitor/RunningQueriesTable';
import RequestTraceControls from './queryMonitor/RequestTraceControls';
import RequestTraceTable from './queryMonitor/RequestTraceTable';
import QueryShapesTable from './queryMonitor/QueryShapesTable';
import QueryLogTable from './queryMonitor/QueryLogTable';
import QueryDetailDialog from './queryMonitor/QueryDetailDialog';

export { AdvicePanel } from './queryMonitor/QueryAdvicePanel';

/**
 * Query monitoring, ordered by the questions of an incident: what is stuck now, can I stop it, how do I reproduce it.
 * Running queries come first because they appear in no log until they finish.
 */
const QueryMonitor = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const confirm = useConfirm();

  const [overviewData, setOverviewData] = useState(null);
  const [runningQueries, setRunning] = useState([]);
  const [entries, setEntries] = useState([]);
  const [shapes, setShapes] = useState([]);
  const [view, setView] = useState('grouped');
  const [hours, setHours] = useState(24);
  const [detail, setDetail] = useState(null);
  const [traceState, setTraceState] = useState({ enabled: false, minMs: 0, traces: [] });
  const [open, setOpen] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoadingState] = useState(false);
  const [hint, setHint] = useState(null);
  const [advice, setAdvice] = useState(null);
  const navigate = useNavigate();

  const fetchData = useCallback(async () => {
    setLoadingState(true);
    try {
      const apiHeaders = { ...getApiHeaders() };
      const [l, r, p, g] = await Promise.all([
        fetch(`${getBackendUrl()}/api/query-monitor/overview?hours=${hours}`, { headers: apiHeaders }),
        fetch(`${getBackendUrl()}/api/query-monitor/running`, { headers: apiHeaders }),
        fetch(`${getBackendUrl()}/api/query-monitor/log?hours=${hours}`
              + `&sort=${view === 'recent' ? 'recent' : 'slow'}&limit=100`, { headers: apiHeaders }),
        fetch(`${getBackendUrl()}/api/query-monitor/grouped?hours=${hours}&limit=50`, { headers: apiHeaders })
      ]);
      if (l.ok) setOverviewData(await l.json());
      if (r.ok) setRunning(await r.json());
      if (p.ok) setEntries(await p.json());
      if (g.ok) setShapes(await g.json());
      const tr = await fetch(`${getBackendUrl()}/api/query-monitor/trace`, { headers: apiHeaders });
      if (tr.ok) setTraceState(await tr.json());
    } catch (e) {
      setHint(t('queryMonitor.loadFailed', { defaultValue: 'Could not load query monitoring data' }));
    } finally {
      setLoadingState(false);
    }
  }, [hours, view, t, getBackendUrl, getApiHeaders]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Polled more often than workflow monitoring: a stuck query is worth seeing while it runs.
  useEffect(() => {
    const pollTimer = setInterval(fetchData, 5000);
    return () => clearInterval(pollTimer);
  }, [fetchData]);

  const cancel = async (l) => {
    if (!(await confirm({
      message: t('queryMonitor.cancelConfirm', {
        defaultValue: 'Stop this query? The workflow or page waiting for it will fail.' })
    }))) return;
    const r = await fetch(`${getBackendUrl()}/api/query-monitor/running/${l.id}/cancel`,
      { method: 'POST', headers: { ...getApiHeaders() } });
    const d = await r.json().catch(() => ({}));
    setHint(r.ok
      ? t('queryMonitor.cancelled', { defaultValue: 'Query stopped' })
      : d.error || t('queryMonitor.cancelFailed', { defaultValue: 'Could not stop the query' }));
    fetchData();
  };

  const rerunQuery = async (id) => {
    setResult({ isRunning: true });
    const r = await fetch(`${getBackendUrl()}/api/query-monitor/log/${id}/rerun`,
      { method: 'POST', headers: { ...getApiHeaders() } });
    const d = await r.json().catch(() => ({}));
    setResult({ art: 'rerun', ok: r.ok, ...d });
  };

  /** Advice from estimates first: ANALYZE re-runs the slow statement, so the measured version is a deliberate extra click. */
  const rat = async (id, analyse) => {
    setAdvice({ isRunning: true });
    setResult(null);
    const r = await fetch(
      `${getBackendUrl()}/api/query-advisor/log/${id}?analyse=${analyse ? 'true' : 'false'}`,
      { method: 'POST', headers: { ...getApiHeaders() } });
    const d = await r.json().catch(() => ({}));
    setAdvice({ ok: r.ok, analysed: analyse, ...d });
  };

  /**
   * Takes a recommended index into a schema model (never the database) and opens its plan.
   * The model is always picked explicitly, so an index never lands in the wrong environment's description.
   */
  const adopt = async (statement, reason, modelUuid) => {
    const models = advice?.models || [];
    if (models.length === 0) {
      setHint(advice?.modelsNote || 'There is no schema model for this data source yet.');
      return;
    }
    const model = models.find(m => m.uuid === modelUuid);
    if (!model) {
      setHint('Pick which model this index should go into.');
      return;
    }
    const ok = await confirm({
      title: `Take this recommendation into ${model.name}?`,
      message: `${statement}\n\nThis is a recommendation, not a decision. It changes the`
        + ` DESCRIPTION of ${model.dataSource} / ${model.schema} - no index is created in any`
        + ` database by this. What follows is a plan that says what building it would really`
        + ` cost on the real table, and that plan still has to be applied deliberately.`,
      confirmText: 'Take it into the model'
    });
    if (!ok) return;
    const r = await fetch(`${getBackendUrl()}/api/schema-models/${model.uuid}/indexes`,
      { method: 'POST',
        headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ statement, reason }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setHint(d.message || 'The index could not be added to the model.');
      return;
    }
    navigate(`/data-management/modelling?model=${model.uuid}&tab=plan`);
  };

  const plan = async (id) => {
    setResult({ isRunning: true });
    const r = await fetch(`${getBackendUrl()}/api/query-monitor/log/${id}/explain`,
      { method: 'POST', headers: { ...getApiHeaders() } });
    const d = await r.json().catch(() => ({}));
    setResult({ art: 'plan', ok: r.ok, ...d });
  };

  const showExample = async (exampleId) => {
    const r = await fetch(`${getBackendUrl()}/api/query-monitor/log/${exampleId}`,
      { headers: { ...getApiHeaders() } });
    if (r.ok) { setDetail(await r.json()); setResult(null); }
  };

  const toggleTrace = async (enabled) => {
    const r = await fetch(`${getBackendUrl()}/api/query-monitor/trace/toggle`,
      { method: 'POST', headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, minMs: traceState.minMs }) });
    setHint(r.ok
      ? (enabled ? t('queryMonitor.traceOn', { defaultValue: 'Tracing every request now' })
             : t('queryMonitor.traceOff', { defaultValue: 'Tracing stopped' }))
      : t('queryMonitor.traceFailed', { defaultValue: 'Could not change the setting' }));
    fetchData();
  };

  const clearTraces = async () => {
    await fetch(`${getBackendUrl()}/api/query-monitor/trace/clear`,
      { method: 'POST', headers: { ...getApiHeaders() } });
    setOpen(null);
    fetchData();
  };

  const tile = (displayLabel, value, Icon, tone) => (
    <div className={`data-management-kpi data-management-kpi--${tone}`}>
      <span className="data-management-kpi__label"><Icon size={13} aria-hidden="true" />{displayLabel}</span>
      <span className="data-management-kpi__value">{value ?? 0}</span>
    </div>
  );

  const views = [
    ['grouped', t('queryMonitor.byShape', { defaultValue: 'By query shape' })],
    ['slow', t('queryMonitor.slowest2', { defaultValue: 'Slowest' })],
    ['recent', t('queryMonitor.newest', { defaultValue: 'Newest' })],
    ['perf', t('queryMonitor.trace', { defaultValue: 'Traces' })]
  ];

  return (
    <div className="wf-list-page data-management-stack">
      <PageHeader
        title={t('queryMonitor.title', { defaultValue: 'Query monitoring' })}
        description={t('queryMonitor.subtitle', { defaultValue: 'What is running now, what was slow, and how to reproduce it.' })}
        meta={overviewData ? `${t('queryMonitor.threshold', { defaultValue: 'Slow means' })} ≥ ${duration(overviewData.slowMs)}` : undefined}
      >
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))}
                className="data-management-select" aria-label={t('queryMonitor.period', { defaultValue: 'Period' })}>
          <option value={1}>{t('queryMonitor.lastHour', { defaultValue: 'Last hour' })}</option>
          <option value={24}>{t('queryMonitor.last24h', { defaultValue: 'Last 24 hours' })}</option>
          <option value={168}>{t('queryMonitor.last7d', { defaultValue: 'Last 7 days' })}</option>
        </select>
        <button type="button" onClick={fetchData} disabled={loading} className="cx-btn cx-btn--icon"
                title={t('common.refresh', { defaultValue: 'Refresh' })}
                aria-label={t('common.refresh', { defaultValue: 'Refresh' })}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </PageHeader>

      {hint && (
        <div className="data-management-notice" role="status">
          <Info size={14} aria-hidden="true" style={{ color: 'var(--cs-accent, #2d72d2)' }} />
          <span style={{ flex: 1 }}>{hint}</span>
          <button type="button" className="cx-btn cx-btn--icon" style={{ width: 20, height: 20, border: 0 }}
                  onClick={() => setHint(null)} aria-label={t('queryMonitor.dismiss', { defaultValue: 'Dismiss' })}>
            <X size={13} />
          </button>
        </div>
      )}

      <div className="data-management-kpis" style={{ marginBottom: 0 }}>
        {tile(t('queryMonitor.running', { defaultValue: 'Running now' }), overviewData?.running, Activity, 'accent')}
        {tile(t('queryMonitor.slowCount', { defaultValue: 'Slow' }), overviewData?.slow, Clock, 'warn')}
        {tile(t('queryMonitor.failedCount', { defaultValue: 'Failed' }), overviewData?.failed, AlertTriangle, 'danger')}
        {tile(t('queryMonitor.slowest', { defaultValue: 'Slowest' }), duration(overviewData?.slowestMs), Zap, 'neutral')}
      </div>

      <RunningQueriesTable runningQueries={runningQueries} onCancel={cancel} t={t} />

      <div>
        <div className="data-management-tabs" role="tablist" aria-label={t('queryMonitor.views', { defaultValue: 'Views' })}>
          {views.map(([value, text]) => (
            <button key={value} type="button" role="tab" aria-selected={view === value}
                    onClick={() => setView(value)} className="data-management-tab">
              {text}
            </button>
          ))}
        </div>

        {view === 'perf' && (
          <RequestTraceControls traceState={traceState} onToggle={toggleTrace} onClear={clearTraces} t={t} />
        )}

        <div className="cx-table-card" role="tabpanel">
          <div className="overflow-x-auto">
            {view === 'perf' ? (
              <RequestTraceTable traceState={traceState} open={open} setOpen={setOpen} t={t} />
            ) : view === 'grouped' ? (
              <QueryShapesTable shapes={shapes} onShowExample={showExample} t={t} />
            ) : (
              <QueryLogTable entries={entries} onSelect={(q) => { setDetail(q); setResult(null); }} t={t} />
            )}
          </div>
        </div>
      </div>

      {detail && (
        <QueryDetailDialog
          detail={detail} advice={advice} result={result}
          onClose={() => { setDetail(null); setResult(null); }}
          onPlan={plan} onAdvise={rat} onRerun={rerunQuery} onAdopt={adopt}
          onCloseAdvice={() => setAdvice(null)} t={t}
        />
      )}
    </div>
  );
};

export default QueryMonitor;
