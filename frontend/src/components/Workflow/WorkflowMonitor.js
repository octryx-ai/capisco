import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle, Clock, PauseCircle, RefreshCw, RotateCcw, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell } from '../ui';

/**
 * Workflow monitoring that answers whether something is wrong right now.
 * Failed runs stand at the top, with the node they failed at and the message.
 */
const WorkflowMonitor = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [overview, setOverview] = useState(null);
  const [runs, setRuns] = useState([]);
  const [filter, setFilter] = useState('failed');
  const [hours, setHours] = useState(24);
  const [detail, setDetail] = useState(null);
  const [instances, setInstances] = useState([]);
  const [reporting, setReporting] = useState(null);
  const [loading, setLoadingState] = useState(false);
  const [hint, setHint] = useState(null);

  const fetchData = useCallback(async () => {
    setLoadingState(true);
    try {
      const apiHeaders = { ...getApiHeaders() };
      const [l, r, i] = await Promise.all([
        fetch(`${getBackendUrl()}/api/workflow-monitor/overview?hours=${hours}`, { headers: apiHeaders }),
        fetch(`${getBackendUrl()}/api/workflow-monitor/runs?hours=${hours}` + `${filter ? `&status=${filter}` : ''}&limit=100`, { headers: apiHeaders }),
        // Waiting instances: the number on the tile does not answer WHAT
        // something is waiting on - that needs the list.
        fetch(`${getBackendUrl()}/api/workflow-instances`, { headers: apiHeaders })
      ]);
      if (l.ok) setOverview(await l.json());
      if (r.ok) setRuns(await r.json());
      if (i.ok) setInstances(await i.json());
    } catch (e) {
      setHint(t('monitor.loadFailed', { defaultValue: 'Could not load monitoring data' }));
    } finally {
      setLoadingState(false);
    }
  }, [filter, hours, t, getBackendUrl, getApiHeaders]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Reload automatically: a monitoring page you have to refresh by hand does
  // not get left open - and then it monitors nothing.
  useEffect(() => {
    const pollTimer = setInterval(fetchData, 20000);
    return () => clearInterval(pollTimer);
  }, [fetchData]);

  const fetchDetail = async executionId => {
    const r = await fetch(`${getBackendUrl()}/api/workflow-monitor/runs/${executionId}`, { headers: { ...getApiHeaders() } });
    if (r.ok) setDetail(await r.json());
  };

  const retry = async executionId => {
    setHint(null);
    const r = await fetch(`${getBackendUrl()}/api/workflow-monitor/runs/${executionId}/retry`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' }
    });
    const d = await r.json().catch(() => ({}));
    setHint(
      r.ok
        ? `${t('monitor.retried', { defaultValue: 'Retried' })}: ${d.status || ''} ${d.summary?.message || ''}`
        : d.error || t('monitor.retryFailed', { defaultValue: 'Retry failed' })
    );
    fetchData();
  };

  const migrateWait = async waitId => {
    const r = await fetch(`${getBackendUrl()}/api/workflow-instances/${waitId}/migrate`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: '{}'
    });
    const d = await r.json().catch(() => ({}));
    setHint(
      r.ok
        ? `${t('monitor.migrated', { defaultValue: 'Migrated' })}: ${d.fromVersion} → ${d.toVersion}`
        : d.error || t('monitor.migrateFailed', { defaultValue: 'Migration failed' })
    );
    fetchData();
  };

  // Two kinds of waiting, two paths: an event wait is ended, a scheduled job
  // is cancelled. In both cases the workflow stays where it is - it does not
  // continue.
  const cancel = async i => {
    const routePath = i.kind === 'timer' ? `/api/workflow/jobs/${i.waitId}/cancel` : `/api/workflow-events/waiting/${i.waitId}/cancel`;
    const r = await fetch(`${getBackendUrl()}${routePath}`, { method: 'POST', headers: { ...getApiHeaders() } });
    setHint(
      r.ok
        ? t('monitor.waitCancelled', { defaultValue: 'Wait cancelled - the workflow stays where it is' })
        : t('monitor.cancelFailed', { defaultValue: 'Could not cancel' })
    );
    fetchData();
  };

  const reportEvent = async () => {
    const r = await fetch(`${getBackendUrl()}/api/workflow-events`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventName: reporting.eventName,
        correlationKey: reporting.correlationKey,
        payload: (() => {
          try {
            return JSON.parse(reporting.payload || '{}');
          } catch {
            return {};
          }
        })()
      })
    });
    const d = await r.json().catch(() => ({}));
    setReporting(null);
    setHint(
      r.ok
        ? `${t('monitor.signalled', { defaultValue: 'Event reported' })}: ${d.resumed} ` + t('monitor.resumed', { defaultValue: 'workflow(s) continued' })
        : t('monitor.signalFailed', { defaultValue: 'Could not report the event' })
    );
    fetchData();
  };

  const tile = (displayLabel, value, Icon, color) => (
    <div className="bg-white border border-gray-200 rounded-md p-4 flex items-center gap-3">
      <Icon size={22} className={color} />
      <div>
        <div className="text-2xl font-semibold">{value ?? 0}</div>
        <div className="text-xs text-gray-500 dark:text-gray-400">{displayLabel}</div>
      </div>
    </div>
  );

  const status = overview?.byStatus || {};

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">{t('monitor.title', { defaultValue: 'Workflow monitoring' })}</h1>
        <div className="flex items-center gap-2">
          <select value={hours} onChange={e => setHours(Number(e.target.value))} className="input input-sm">
            <option value={1}>{t('monitor.lastHour', { defaultValue: 'Last hour' })}</option>
            <option value={24}>{t('monitor.last24h', { defaultValue: 'Last 24 hours' })}</option>
            <option value={168}>{t('monitor.last7d', { defaultValue: 'Last 7 days' })}</option>
          </select>
          <button onClick={fetchData} disabled={loading} className="btn-secondary btn-sm gap-1">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {t('common.refresh', { defaultValue: 'Refresh' })}
          </button>
        </div>
      </div>

      {hint && (
        <div className="mb-4 p-3 rounded border border-blue-200 bg-blue-50 text-sm text-blue-900 flex justify-between">
          <span>{hint}</span>
          <button onClick={() => setHint(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {tile(t('monitor.failed', { defaultValue: 'Failed' }), status.failed, AlertTriangle, 'text-red-600')}
        {tile(t('monitor.completed', { defaultValue: 'Completed' }), status.completed, CheckCircle, 'text-green-600')}
        {tile(t('monitor.paused', { defaultValue: 'Paused' }), status.paused, PauseCircle, 'text-amber-600')}
        {tile(t('monitor.waiting', { defaultValue: 'Pending' }), overview?.waiting, PauseCircle, 'text-blue-600')}
      </div>

      {/* Notable workflows: grouped, not run by run - "17 errors, all at the
          same node" is a different situation from 17 different ones. */}
      {overview?.failing?.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-medium text-gray-700 mb-2">{t('monitor.needsAttention', { defaultValue: 'Needs attention' })}</h2>
          <div className="space-y-2">
            {overview.failing.map(f => (
              <div key={f.workflowName || f.workflowId} className="border border-red-200 bg-red-50 rounded p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{f.workflowName || `#${f.workflowId}`}</span>
                  <span className="text-red-700">
                    {f.failures} {t('monitor.failures', { defaultValue: 'failures' })}
                  </span>
                </div>
                <div className="text-gray-700 mt-1">
                  {f.lastFailedNode && <span className="font-mono text-xs bg-white border border-red-200 rounded px-1 mr-2">{f.lastFailedNode}</span>}
                  {f.lastError}
                </div>
                {f.executionId && (
                  <button onClick={() => fetchDetail(f.executionId)} className="btn-link mt-2">
                    {t('monitor.showRun', { defaultValue: 'Show run' })}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Waiting instances: until now only their number was shown. Anyone who
          wants to know WHAT something is waiting on - and to resolve it -
          needs the list and the three actions: raise the event, switch
          version, cancel. */}
      {instances.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-medium text-gray-700 mb-2">{t('monitor.waitingInstances', { defaultValue: 'Pending instances' })}</h2>
          <div className="border border-gray-200 rounded-md overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-left p-2">{t('monitor.workflow', { defaultValue: 'Workflow' })}</th>
                  <th className="text-left p-2">{t('monitor.waitsFor', { defaultValue: 'Waits for' })}</th>
                  <th className="text-left p-2">{t('monitor.until', { defaultValue: 'Until' })}</th>
                  <th className="text-left p-2">{t('monitor.version', { defaultValue: 'Version' })}</th>
                  <th className="text-right p-2"></th>
                </tr>
              </thead>
              <tbody>
                {instances.map(i => (
                  <tr key={i.waitId} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="p-2">
                      {i.workflowName || `#${i.workflowId}`}
                      <div className="text-xs text-gray-500 font-mono">{i.nodeId}</div>
                    </td>
                    <td className="p-2">
                      {i.kind === 'timer' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-600">
                          <Clock size={12} />
                          {t('monitor.waitsForTime', { defaultValue: 'a point in time' })}
                          {i.timerMode && <span className="text-gray-500 font-mono">({i.timerMode})</span>}
                        </span>
                      ) : (
                        <>
                          <span className="font-mono text-xs">{i.eventName}</span>
                          {i.correlationKey && <div className="text-xs text-gray-500 dark:text-gray-400">{i.correlationKey}</div>}
                        </>
                      )}
                    </td>
                    <td className="p-2 text-xs text-gray-500 dark:text-gray-400">
                      {i.waitUntil || i.dueAt
                        ? String(i.waitUntil || i.dueAt)
                            .replace('T', ' ')
                            .slice(0, 16)
                        : t('monitor.noDeadline', { defaultValue: 'no deadline' })}
                    </td>
                    <td className="p-2 text-xs">
                      v{i.instanceVersion}
                      {i.outdated && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          {t('monitor.outdated', { defaultValue: 'older than' })} v{i.latestVersion}
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-right whitespace-nowrap">
                      {/* A timer wait cannot be "raised" - it comes from the
                          clock, not from outside. */}
                      {i.kind !== 'timer' && (
                        <button
                          onClick={() => setReporting({ eventName: i.eventName, correlationKey: i.correlationKey || '', payload: '{}' })}
                          className="btn-link mr-3"
                        >
                          {t('monitor.signal', { defaultValue: 'Report event' })}
                        </button>
                      )}
                      {i.outdated && i.migratable && (
                        <button onClick={() => migrateWait(i.waitId)} className="btn-link mr-3">
                          {t('monitor.migrate', { defaultValue: 'Move to v' })}
                          {i.latestVersion}
                        </button>
                      )}
                      {i.outdated && !i.migratable && (
                        <span
                          className="text-xs text-gray-500 mr-3"
                          title={t('monitor.notMigratableHint', {
                            defaultValue: 'The newer version no longer has this node - the instance would have nowhere to resume'
                          })}
                        >
                          {t('monitor.notMigratable', { defaultValue: 'not movable' })}
                        </span>
                      )}
                      <button onClick={() => cancel(i)} className="btn-link-danger">
                        {t('monitor.cancelWait', { defaultValue: 'Cancel' })}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex items-center gap-4 border-b border-gray-200 dark:border-gray-700 mb-3">
        {['failed', 'paused', 'completed', ''].map(s => (
          <button
            key={s || 'all'}
            onClick={() => setFilter(s)}
            className={`py-2 px-1 -mb-px text-sm border-b-2 transition-colors ${
              filter === s
                ? 'border-blue-600 text-gray-900 dark:text-gray-100 font-semibold'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 font-medium'
            }`}
          >
            {s ? t(`monitor.${s}`, { defaultValue: s }) : t('monitor.all', { defaultValue: 'All' })}
          </button>
        ))}
      </div>

      <div className="border border-gray-200 rounded-md overflow-hidden overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-left p-2">{t('monitor.workflow', { defaultValue: 'Workflow' })}</th>
              <th className="text-left p-2">{t('monitor.status', { defaultValue: 'Status' })}</th>
              <th className="text-left p-2">{t('monitor.node', { defaultValue: 'Node' })}</th>
              <th className="text-left p-2">{t('monitor.message', { defaultValue: 'Message' })}</th>
              <th className="text-left p-2">{t('monitor.startedAt', { defaultValue: 'Started' })}</th>
              <th className="text-right p-2">{t('monitor.actions', { defaultValue: 'Actions' })}</th>
            </tr>
          </thead>
          <tbody>
            {runs.map(l => (
              <tr key={l.executionId} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="p-2">
                  {l.workflowName || `#${l.workflowId}`}
                  <span className="text-gray-500 ml-1">v{l.workflowVersion}</span>
                </td>
                <td className="p-2">
                  <span
                    className={`px-2 py-0.5 rounded text-xs ${
                      l.status === 'failed' ? 'bg-red-100 text-red-800' : l.status === 'paused' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'
                    }`}
                  >
                    {l.status}
                  </span>
                </td>
                <td className="p-2 font-mono text-xs">{l.failedNode || l.pausedNodeId || '—'}</td>
                <td className="p-2 text-gray-700 max-w-md truncate" title={l.error || ''}>
                  {l.error || '—'}
                </td>
                <td className="p-2 text-gray-500 dark:text-gray-400 text-xs">
                  {l.startedAt ? String(l.startedAt).replace('T', ' ').slice(0, 19) : '—'}
                  {l.durationMs != null && <span className="ml-1">({l.durationMs} ms)</span>}
                </td>
                <td className="p-2 text-right whitespace-nowrap">
                  <button onClick={() => fetchDetail(l.executionId)} className="btn-link mr-3">
                    {t('monitor.details', { defaultValue: 'Details' })}
                  </button>
                  {l.status === 'failed' && (
                    <button onClick={() => retry(l.executionId)} className="btn-link gap-1">
                      <RotateCcw size={12} />
                      {t('monitor.retry', { defaultValue: 'Retry' })}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {runs.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-gray-500 dark:text-gray-400">
                  {t('monitor.noRuns', { defaultValue: 'No runs in this window' })}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {reporting && (
        <DialogShell onClose={() => setReporting(null)} width="28rem" labelledBy="workflowmonitor-dialog-title">
          <div className="p-6">
            <div className="flex justify-between items-center mb-3">
              <h2 id="workflowmonitor-dialog-title" className="text-base font-semibold text-gray-900">
                {t('monitor.signal', { defaultValue: 'Report event' })}
              </h2>
              <button onClick={() => setReporting(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-600 mb-3">
              {t('monitor.signalHint', {
                defaultValue: 'Every workflow waiting for this event and key continues.'
              })}
            </p>
            <div className="mb-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('monitor.event', { defaultValue: 'Event' })}</label>
              <input value={reporting.eventName} onChange={e => setReporting({ ...reporting, eventName: e.target.value })} className="input w-full font-mono" />
            </div>
            <div className="mb-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('monitor.correlation', { defaultValue: 'Correlation key' })}</label>
              <input
                value={reporting.correlationKey}
                onChange={e => setReporting({ ...reporting, correlationKey: e.target.value })}
                className="input w-full font-mono"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {t('monitor.correlationHint', {
                  defaultValue: 'Empty means: every workflow waiting for this event, regardless of its correlation key.'
                })}
              </p>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('monitor.payload', { defaultValue: 'Data (JSON)' })}</label>
              <textarea
                rows={4}
                value={reporting.payload}
                onChange={e => setReporting({ ...reporting, payload: e.target.value })}
                className="input w-full font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setReporting(null)} className="btn-secondary">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button onClick={reportEvent} className="btn-primary">
                {t('monitor.signal', { defaultValue: 'Report event' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}

      {detail && (
        <DialogShell onClose={() => setDetail(null)} width="48rem" labelledBy="workflowmonitor-dialog-title-2">
          <div className="p-6">
            <div className="flex justify-between items-center mb-3">
              <h2 id="workflowmonitor-dialog-title-2" className="text-base font-semibold text-gray-900">
                {detail.workflowName} <span className="text-gray-500">v{detail.workflowVersion}</span>
              </h2>
              <button onClick={() => setDetail(null)}>
                <X size={18} />
              </button>
            </div>
            {detail.error && <div className="mb-3 p-2 rounded bg-red-50 border border-red-200 text-sm text-red-900">{detail.error}</div>}
            {/* The whole path: only there can you see what still ran BEFORE the error. */}
            <div className="text-xs font-mono space-y-1">
              {(detail.executionPath || [])
                .filter(s => s.status !== 'running')
                .map((s, n) => (
                  <div
                    key={n}
                    className={`flex gap-2 ${
                      s.status === 'error' ? 'text-red-700 font-semibold' : s.status === 'simulated' ? 'text-amber-700' : 'text-gray-700'
                    }`}
                  >
                    <span className="w-16 shrink-0">{s.status}</span>
                    <span className="w-40 shrink-0">{s.nodeId}</span>
                    <span className="truncate">{s.message}</span>
                  </div>
                ))}
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default WorkflowMonitor;
