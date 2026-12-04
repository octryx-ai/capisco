import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, Database, Info, Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import api from '../../services/api';
import { useConfirm } from '../../context/ConfirmContext';
import { HOUSEKEEPING_API as API } from './housekeeping/housekeepingApi';
import { words } from './housekeeping/housekeepingText';
import RetentionRuleCard from './housekeeping/RetentionRuleCard';
import DatasetRuleForm from './housekeeping/DatasetRuleForm';
import HousekeepingRunReport from './housekeeping/HousekeepingRunReport';

/**
 * What gets thrown away, and when: every rule shows its wording, what the current setting would remove now, and its last run.
 * Previews are read-only, which is what makes it safe to try values.
 */
export default function Housekeeping() {
  const { t } = useTranslation();
  const T = words(t);
  const confirm = useConfirm();
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const [authored, setAuthored] = useState([]);
  const [dataSources, setDataSources] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api.get(`${API}/api/housekeeping/rules`)
      .then((r) => { setRules(r.data); setError(null); })
      .catch((e) => setError(e?.response?.data?.message || T('housekeeping.loadFailed', 'Could not load the rules.')))
      .finally(() => setLoading(false));
    api.get(`${API}/api/housekeeping/dataset-rules`)
      .then((r) => setAuthored(r.data))
      .catch(() => setAuthored([]));
  }, []);

  // Only needed by the form, and only for its picker.
  useEffect(() => {
    api.get(`${API}/api/datasources`)
      .then((r) => setDataSources(Array.isArray(r.data) ? r.data : (r.data?.content || [])))
      .catch(() => setDataSources([]));
  }, []);

  const removeAuthored = async (rule) => {
    const ok = await confirm({
      title: rule.name,
      message: T('housekeeping.deleteConfirm', 'Deleting the rule stops the cleaning. Nothing already'
        + ' removed comes back, and nothing more is removed.'),
      confirmText: T('housekeeping.deleteConfirmDo', 'Delete the rule'),
      danger: true
    });
    if (!ok) return;
    await api.delete(`${API}/api/housekeeping/dataset-rules/${rule.uuid}`);
    load();
  };

  useEffect(() => { load(); }, [load]);

  const runAll = async () => {
    const ok = await confirm({
      title: T('housekeeping.runAllTitle', 'Run every rule now'),
      message: T('housekeeping.runAllConfirm',
        'Rules not set to report-only will remove rows. This cannot be undone.'),
      confirmText: T('housekeeping.runAllDo', 'Run them'),
      danger: true
    });
    if (!ok) return;
    setRunning(true);
    try {
      const r = await api.post(`${API}/api/housekeeping/run`);
      setReport(r.data);
      load();
    } finally {
      setRunning(false);
    }
  };

  const armed = rules.filter((r) => r.enabled && r.available && !r.dryRun).length;

  return (
    <div className="p-6 max-w-6xl">
      <div className="flex items-start justify-between gap-4 mb-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100
            flex items-center gap-2">
            <Archive size={24} /> {T('housekeeping.title', 'Housekeeping')}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {T('housekeeping.subtitle', 'What gets thrown away, and when. The sweep runs nightly on a'
              + ' worker instance; everything here can also be run by hand.')}
          </p>
        </div>
        <button
          type="button"
          onClick={runAll}
          disabled={running || loading}
          className="btn-primary gap-2"
        >
          {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {T('housekeeping.runAll', 'Run every rule')}
        </button>
      </div>

      <div className="mb-4 p-3 rounded bg-blue-50 dark:bg-blue-950
        text-sm text-blue-900 dark:text-blue-100 flex gap-2">
        <Info size={16} className="shrink-0 mt-0.5" />
        <span>
          {T('housekeeping.armed', '{{armed}} of {{total}} rules will actually remove rows; the rest are'
            + ' switched off or set to report only. Changing a number shows what it would cost'
            + ' before you save it, and asking never removes anything.',
            { armed, total: rules.length })}
        </span>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded bg-red-50 dark:bg-red-950
          text-red-800 dark:text-red-200 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 py-8">
          <Loader2 size={16} className="animate-spin" /> {T('housekeeping.loading', 'Loading…')}
        </div>
      ) : (
        <>
          {/* Platform tables are fixed and ours; dataset rules point at external databases and were written here. */}
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mt-6 mb-1
            flex items-center gap-2">
            <Archive size={18} /> {T('housekeeping.ownData', "The platform's own data")}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            {T('housekeeping.ownDataNote', 'Built in. What you set here is an operational decision for'
              + ' this installation and does not travel with the staging — production decides'
              + ' how far back it can still look.')}
          </p>
          {rules.filter((r) => r.scope !== 'DATASET').map((rule) => (
            <RetentionRuleCard key={rule.id} rule={rule} onChanged={load}
                  onRan={(one) => setReport([one])} />
          ))}

          <div className="flex items-center justify-between mt-6 mb-1 gap-4 flex-wrap">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100
              flex items-center gap-2">
              <Database size={18} /> {T('housekeeping.datasets', 'Datasets')}
            </h2>
            {!editing && (
              <button type="button" onClick={() => setEditing({})}
                      className="btn-secondary btn-sm gap-1">
                <Plus size={14} /> {T('housekeeping.form.new', 'New rule')}
              </button>
            )}
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            {T('housekeeping.datasetsNote', 'Rules you write, about databases the platform did not'
              + ' create. These travel with the staging — the definition does, whether it is'
              + ' armed does not.')}
          </p>

          {editing && (
            <DatasetRuleForm
              rule={editing.uuid ? editing : null}
              dataSources={dataSources}
              onCancel={() => setEditing(null)}
              onSaved={() => { setEditing(null); load(); }}
            />
          )}

          {authored.length === 0 && !editing && (
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
              {T('housekeeping.noDatasetRules', 'None yet. A rule names a table, a timestamp column,'
                + ' how long to keep, and optionally a condition that must also hold.')}
            </p>
          )}

          {rules.filter((r) => r.scope === 'DATASET').map((rule) => {
            const written = authored.find((a) => `dataset:${a.uuid}` === rule.id);
            return (
              <div key={rule.id}>
                <RetentionRuleCard rule={rule} onChanged={load} onRan={(one) => setReport([one])} />
                {written && (
                  <div className="-mt-2 mb-3 flex items-center gap-3 text-xs
                    text-gray-500 dark:text-gray-400 pl-4">
                    <span className="font-mono">
                      {written.dataSourceName} · {written.tableName} · {written.timeColumn}
                      {written.condition ? ` · ${written.condition}` : ''}
                    </span>
                    <button type="button" onClick={() => setEditing(written)}
                            className="btn-link gap-1">
                      <Pencil size={12} /> {T('housekeeping.edit', 'edit')}
                    </button>
                    <button type="button" onClick={() => removeAuthored(written)}
                            className="btn-link-danger gap-1">
                      <Trash2 size={12} /> {T('housekeeping.delete', 'delete')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {report && <HousekeepingRunReport report={report} />}
    </div>
  );
}
