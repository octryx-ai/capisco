import WorkbenchQueryPlan from './WorkbenchQueryPlan';
import WorkbenchQueryResult from './WorkbenchQueryResult';
import WorkbenchKeyValueReader from './WorkbenchKeyValueReader';
import WorkbenchSchemaBrowser from './WorkbenchSchemaBrowser';
import { useLocation } from 'react-router-dom';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Gauge, Loader2, Lock, Play, Save, X } from 'lucide-react';
import api from '../../../services/api';
import { getBackendUrl } from '../../../appbuilder/utils/backend';
import { PageHeader } from '../../ui';
import '../../ui/capisco-data.css';
import '../../ui/capisco-forms.css';
import './workbench.css';

const API = getBackendUrl();

/** The read-only workbench supports SQL statements, plans and schema browsing, or key-value reads depending on the source. */
export default function WorkbenchPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const suggestion = location.state || {};
  const [dataSources, setDataSources] = useState([]);
  const [selected, setSelected] = useState(suggestion.assistantDataSourceId ? String(suggestion.assistantDataSourceId) : '');
  const [schema, setSchema] = useState('');
  const [tables, setTables] = useState([]);
  const [openTable, setOpenTable] = useState(null);
  const [columns, setColumns] = useState({});

  const [sql, setSql] = useState(suggestion.assistantSql || '');
  const [limit, setLimit] = useState(200);
  const [result, setResult] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);

  const [kvOperation, setKvOperation] = useState('SCAN');
  const [kvKey, setKvKey] = useState('');
  const [kvTable, setKvTable] = useState('');
  const [kvResult, setKvResult] = useState(null);
  const [pools, setPools] = useState(null);
  const [saving, setSaving] = useState(null);
  // The picked source's engine as far as plans go: {engine, plannable, measurable}.
  const [planEngine, setPlanEngine] = useState(null);

  const source = dataSources.find(d => String(d.id) === String(selected));
  const isKeyValue = source && ['REDIS', 'DYNAMODB'].includes(String(source.sourceType || '').toUpperCase());

  /* The backend reports whether the selected engine can generate or measure a plan. */
  useEffect(() => {
    setPlanEngine(null);
    if (!selected || isKeyValue) return undefined;
    let gone = false;
    api
      .get(`${API}/api/workbench/${selected}/engine`)
      .then(r => {
        if (!gone) setPlanEngine(r.data || null);
      })
      .catch(() => {
        /* unknown engine: the buttons stay as they were */
      });
    return () => {
      gone = true;
    };
  }, [selected, isKeyValue]);

  const canPlan = planEngine?.plannable !== false;
  const canMeasure = canPlan && planEngine?.measurable !== false;
  const noMeasureReason = !canPlan
    ? t('workbench.noPlan', { defaultValue: 'This data source cannot show a query plan.' })
    : t('workbench.noMeasuredPlan', {
        defaultValue: '{{engine}} has no measured plan - its plan shows what will be read, not how long it took.',
        engine: planEngine?.engine || ''
      });

  useEffect(() => {
    api
      .get(`${API}/api/datasources`)
      .then(r => setDataSources(r.data || []))
      .catch(e => setError(readError(e)));
  }, []);

  const loadTables = useCallback(async (id, inSchema) => {
    setBusy('tables');
    try {
      const { data } = await api.get(`${API}/api/workbench/${id}/tables`, { params: { schema: inSchema || undefined } });
      setTables(data || []);
    } catch (e) {
      setError(readError(e));
    } finally {
      setBusy('');
    }
  }, []);

  const pick = id => {
    setSelected(id);
    setTables([]);
    setResult(null);
    setPlan(null);
    setError(null);
    setKvResult(null);
    const found = dataSources.find(d => String(d.id) === String(id));
    const inSchema = found?.schema || '';
    setSchema(inSchema);
    if (found && !['REDIS', 'DYNAMODB'].includes(String(found.sourceType || '').toUpperCase())) {
      loadTables(id, inSchema);
    }
  };

  const openColumns = async table => {
    if (openTable === table) {
      setOpenTable(null);
      return;
    }
    setOpenTable(table);
    if (columns[table]) return;
    try {
      const { data } = await api.get(`${API}/api/workbench/${selected}/columns`, { params: { schema: schema || undefined, table } });
      setColumns(c => ({ ...c, [table]: data || [] }));
    } catch (e) {
      setError(readError(e));
    }
  };

  /*
   * How busy the pools are. Read beside the result rather than on a screen of
   * its own: it is the number that explains "why is this waiting", and it is
   * only interesting at the moment somebody is running something.
   */
  const loadPools = useCallback(async () => {
    try {
      const { data } = await api.get(`${API}/api/workbench/pools`);
      setPools(data);
    } catch {
      /* the pool view is never worth an error banner */
    }
  }, []);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  /** Save the current read-only statement as a dataset. */
  const saveAsDataset = async () => {
    if (!saving?.name?.trim()) return;
    setBusy('save');
    setError(null);
    try {
      const { data } = await api.post(`${API}/api/workbench/${selected}/save-as-dataset`, { name: saving.name, description: saving.description, sql });
      setSaving(null);
      setResult(r => (r ? { ...r, message: data.message } : r));
    } catch (e) {
      setError(readError(e));
    } finally {
      setBusy('');
    }
  };

  const run = async () => {
    if (!sql.trim()) return;
    setBusy('run');
    setError(null);
    setPlan(null);
    try {
      const { data } = await api.post(`${API}/api/workbench/${selected}/query`, { sql, limit: Number(limit) || 200 });
      setResult(data);
      loadPools();
    } catch (e) {
      setError(readError(e));
      setResult(null);
    } finally {
      setBusy('');
    }
  };

  const explain = async analyse => {
    if (!sql.trim()) return;
    setBusy(analyse ? 'analyse' : 'explain');
    setError(null);
    try {
      const { data } = await api.post(`${API}/api/workbench/${selected}/explain`, { sql }, { params: { analyse } });
      setPlan(data);
      setResult(null);
    } catch (e) {
      setError(readError(e));
      setPlan(null);
    } finally {
      setBusy('');
    }
  };

  const readKeyValue = async () => {
    setBusy('kv');
    setError(null);
    try {
      const request = { operation: kvOperation };
      if (kvKey) request.key = kvKey;
      if (kvTable) request.table = kvTable;
      const { data } = await api.post(`${API}/api/workbench/${selected}/kv`, request);
      setKvResult(data);
    } catch (e) {
      setError(readError(e));
      setKvResult(null);
    } finally {
      setBusy('');
    }
  };

  /*
   * The pools, said in one badge: the one behind the picked source when there
   * is one, otherwise how many are open. Every pool is listed in the tooltip,
   * and a pool with statements queuing turns the badge amber.
   */
  const poolList = pools?.pools || [];
  const pickedPool = poolList.find(p => String(p.dataSourceId) === String(selected));
  const anyWaiting = poolList.some(p => p.waiting > 0);
  const poolTitle = [pools?.message, ...poolList.map(p => `ds${p.dataSourceId}: ${p.reading}`)].filter(Boolean).join('\n');
  const poolBadge = poolList.length > 0 && (
    <span className={`cx-badge ${(pickedPool ? pickedPool.waiting > 0 : anyWaiting) ? 'cx-badge--warn' : ''}`} title={poolTitle}>
      <Gauge size={11} aria-hidden="true" />
      {pickedPool
        ? t('workbench.poolOf', { defaultValue: 'Pool: {{reading}}', reading: pickedPool.reading })
        : t('workbench.pools', { defaultValue: '{{count}} pools open', count: poolList.length })}
    </span>
  );

  const busyIcon = (key, Icon) => (busy === key ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Icon size={13} aria-hidden="true" />);

  return (
    <div className="data-management-stack">
      <PageHeader
        title={t('workbench.title', { defaultValue: 'Dataset workbench' })}
        description={t('workbench.description', {
          defaultValue:
            'Reading only. Writing is a different act with its own approval, and it goes through the paths that exist for it - not through a console. Statements run through the same monitor as everything else, so one started here can be seen and cancelled there.'
        })}
        meta={
          (selected && !isKeyValue) || poolBadge ? (
            <span className="query-workbench-meta">
              {selected && !isKeyValue && (
                <span className="cx-badge">
                  {busy === 'tables'
                    ? t('workbench.readingTables', { defaultValue: 'Reading…' })
                    : t('workbench.tables', { defaultValue: '{{count}} tables', count: tables.length })}
                </span>
              )}
              {poolBadge}
            </span>
          ) : undefined
        }
      >
        <select
          value={selected}
          onChange={e => pick(e.target.value)}
          className="cx-select query-workbench-source"
          aria-label={t('workbench.source', { defaultValue: 'Data source' })}
        >
          <option value="">{t('workbench.pickSource', { defaultValue: 'Pick a data source…' })}</option>
          {dataSources.map(d => (
            <option key={d.id} value={d.id}>
              {d.name}
              {d.schema ? ` / ${d.schema}` : ''} ({d.sourceType || 'DATABASE'})
            </option>
          ))}
        </select>
        {selected && !isKeyValue && (
          <input
            value={schema}
            onChange={e => setSchema(e.target.value)}
            onBlur={() => loadTables(selected, schema)}
            placeholder={t('workbench.schema', { defaultValue: 'schema' })}
            aria-label={t('workbench.schemaLabel', { defaultValue: 'Schema' })}
            className="cx-input query-workbench-schema"
          />
        )}
      </PageHeader>

      {error && (
        <div className="data-management-notice data-management-notice--error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" />
          <pre className="data-management-mono flex-1" style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
            {error}
          </pre>
          <button
            type="button"
            onClick={() => setError(null)}
            className="cx-btn cx-btn--icon"
            style={{ width: 20, height: 20, border: 0 }}
            aria-label={t('workbench.dismiss', { defaultValue: 'Dismiss' })}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {!selected && (
        <div className="cx-table-card data-management-empty">
          <div className="data-management-empty__title">{t('workbench.empty.title', { defaultValue: 'No data source picked' })}</div>
          <div className="data-management-empty__text">
            {t('workbench.empty.text', {
              defaultValue: 'Pick one in the header to browse its tables and run a read-only statement.'
            })}
          </div>
        </div>
      )}

      {selected && isKeyValue && (
        <WorkbenchKeyValueReader
          source={source}
          t={t}
          kvOperation={kvOperation}
          setKvOperation={setKvOperation}
          kvTable={kvTable}
          setKvTable={setKvTable}
          kvKey={kvKey}
          setKvKey={setKvKey}
          readKeyValue={readKeyValue}
          busy={busy}
          busyIcon={busyIcon}
          kvResult={kvResult}
        />
      )}

      {selected && !isKeyValue && (
        <div className="data-management-split">
          <WorkbenchSchemaBrowser
            t={t}
            schema={schema}
            tables={tables}
            busy={busy}
            openColumns={openColumns}
            openTable={openTable}
            setSql={setSql}
            columns={columns}
          />

          <main className="data-management-stack" style={{ minWidth: 0 }}>
            <div className="cx-table-card">
              <div className="query-workbench-toolbar">
                <button type="button" onClick={run} disabled={busy === 'run' || !sql.trim()} className="cx-btn cx-btn--primary">
                  {busyIcon('run', Play)} {t('workbench.run', { defaultValue: 'Run' })}
                  <span className="query-workbench-kbd" aria-hidden="true">
                    ⌘⏎
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => explain(false)}
                  disabled={!sql.trim() || busy === 'explain' || !canPlan}
                  className="cx-btn"
                  title={canPlan ? undefined : noMeasureReason}
                >
                  {busyIcon('explain', Gauge)} {t('workbench.plan', { defaultValue: 'Plan' })}
                </button>
                <button
                  type="button"
                  onClick={() => explain(true)}
                  disabled={!sql.trim() || busy === 'analyse' || !canMeasure}
                  className="cx-btn"
                  title={canMeasure ? undefined : noMeasureReason}
                >
                  {busy === 'analyse'
                    ? t('workbench.measuring', { defaultValue: 'Measuring…' })
                    : t('workbench.planMeasured', { defaultValue: 'Plan, measured' })}
                </button>
                <button type="button" onClick={() => setSaving({ name: '', description: '' })} disabled={!sql.trim()} className="cx-btn">
                  <Save size={13} aria-hidden="true" /> {t('workbench.saveAsDataset', { defaultValue: 'Save as dataset' })}
                </button>
                <div className="query-workbench-toolbar__right">
                  <label className="query-workbench-rows">
                    {t('workbench.rows', { defaultValue: 'rows' })}
                    <input type="number" value={limit} min={1} max={5000} onChange={e => setLimit(e.target.value)} className="cx-input cx-input--num" />
                  </label>
                  <span className="cx-badge">
                    <Lock size={11} aria-hidden="true" />
                    {t('workbench.readOnly', { defaultValue: 'Read only' })}
                  </span>
                </div>
              </div>
              <textarea
                value={sql}
                onChange={e => setSql(e.target.value)}
                onKeyDown={e => {
                  // Ctrl/Cmd+Enter runs it - the one shortcut every console has,
                  // and the reason people do not reach for the mouse mid-thought.
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    run();
                  }
                }}
                rows={9}
                spellCheck={false}
                placeholder="SELECT …"
                aria-label={t('workbench.statement', { defaultValue: 'Statement' })}
                className="query-workbench-editor"
              />
            </div>

            {saving && (
              <div className="cx-table-card">
                <div className="data-management-sectionbar">
                  <h3 className="data-management-sectionbar__title">
                    <Save size={14} aria-hidden="true" />
                    {t('workbench.save.title', { defaultValue: 'Save this statement as a dataset' })}
                  </h3>
                </div>
                <p className="data-management-sectionbar__help">
                  {t('workbench.save.help', {
                    defaultValue:
                      'The question is saved, not its answers - a dataset returns whatever the data says when somebody asks. Its columns are read the first time it runs.'
                  })}
                </p>
                <div className="query-workbench-form">
                  <input
                    autoFocus
                    value={saving.name}
                    onChange={e => setSaving(s => ({ ...s, name: e.target.value }))}
                    placeholder={t('workbench.save.name', { defaultValue: 'name' })}
                    className="cx-input"
                    style={{ width: '14rem' }}
                  />
                  <input
                    value={saving.description}
                    onChange={e => setSaving(s => ({ ...s, description: e.target.value }))}
                    placeholder={t('workbench.save.description', { defaultValue: 'what it answers' })}
                    className="cx-input cx-input--grow"
                  />
                  <button type="button" onClick={saveAsDataset} disabled={!saving.name.trim() || busy === 'save'} className="cx-btn cx-btn--primary">
                    {busyIcon('save', Save)} {t('workbench.save.save', { defaultValue: 'Save' })}
                  </button>
                  <button type="button" onClick={() => setSaving(null)} className="cx-btn">
                    {t('workbench.cancel', { defaultValue: 'Cancel' })}
                  </button>
                </div>
              </div>
            )}

            {plan && <WorkbenchQueryPlan plan={plan} t={t} />}

            {result && <WorkbenchQueryResult result={result} t={t} />}
          </main>
        </div>
      )}
    </div>
  );
}

function readError(e) {
  return e?.response?.data?.message || e?.message || 'Something went wrong.';
}
