import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Loader2, Plus, X } from 'lucide-react';
import api from '../../../services/api';
import { useConfirm } from '../../../context/ConfirmContext';
import { PageHeader } from '../../ui';
import '../../ui/capisco-data.css';
import { API, readError } from './schemaModelApi';
import useAskDialog from './useAskDialog';
import useModelEditing from './useModelEditing';
import ModelListSidebar from './ModelListSidebar';
import ModelActionBar from './ModelActionBar';
import ModelEditor from './ModelEditor';
import PlanView from './PlanView';
import DriftView from './DriftView';
import HistoryView from './HistoryView';

/**
 * Modelling a schema, and seeing what changing it would cost ("this rewrites 4.2 TB"). Editing the model
 * changes no database, a plan belongs to one environment and starting state, and unknown objects are left alone.
 */
export default function SchemaModellingPage() {
  const confirm = useConfirm();
  const { ask, dialog } = useAskDialog();

  const [dataSources, setDataSources] = useState([]);
  const [models, setModels] = useState([]);
  const [selected, setSelected] = useState(null);
  const [model, setModel] = useState(null);
  const [objects, setObjects] = useState([]);
  const [dirty, setDirty] = useState(false);

  const [environment, setEnvironment] = useState('');
  const [tab, setTab] = useState('model');
  const [plan, setPlan] = useState(null);
  const [drift, setDrift] = useState(null);
  const [plans, setPlans] = useState([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);
  const [dragged, setDragged] = useState(null);
  const [pendingPlan, setPendingPlan] = useState(false);

  const say = (tone, text) => setMessage({ tone, text });

  const load = useCallback(async () => {
    const [ds, ms] = await Promise.all([api.get(`${API}/api/datasources`), api.get(`${API}/api/schema-models`)]);
    setDataSources((ds.data || []).filter(d => d.databaseSource !== false));
    setModels(ms.data || []);
  }, []);

  useEffect(() => {
    load().catch(e => say('error', readError(e)));
  }, [load]);

  const openModel = useCallback(async uuid => {
    setBusy('model');
    try {
      const { data } = await api.get(`${API}/api/schema-models/${uuid}`);
      setSelected(uuid);
      setModel(data);
      setObjects(data.objects || []);
      setDirty(false);
      setPlan(null);
      setDrift(null);
      setEnvironment(String(data.dataSourceId));
      const list = await api.get(`${API}/api/schema-models/${uuid}/plans`);
      setPlans(list.data || []);
      setTab('model');
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  }, []);

  // Arriving from a link (e.g. the query monitor) that names the model and tab to land on.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const wanted = params.get('model');
    if (!wanted || wanted === selected) return;
    const tab = params.get('tab');
    openModel(wanted).then(() => {
      if (tab) setTab(tab);
      // Planning only reads the environment, so it can run on arrival instead of behind a button.
      if (tab === 'plan') setPendingPlan(true);
    });
    // Removed from the address once acted on, so a reload does not re-open it.
    setParams({}, { replace: true });
  }, [params, selected, openModel, setParams]);

  const change = next => {
    setObjects(next);
    setDirty(true);
    setPlan(null);
  };

  const { tables, others, editColumn, addColumn, removeObject, setPolicy, addTable, dropOn } = useModelEditing({
    objects,
    change,
    ask,
    confirm,
    say,
    dragged,
    setDragged
  });

  const save = async () => {
    setBusy('save');
    try {
      const note = await ask({
        title: 'Save the model',
        message: 'Kept with the version, so that "when did this change and to what" has an' + ' answer later. Nothing is applied to any database by saving.',
        placeholder: 'what changed',
        confirmText: 'Save'
      });
      if (note === null) {
        setBusy('');
        return;
      }
      const { data } = await api.put(`${API}/api/schema-models/${selected}`, { objects, note });
      setDirty(false);
      say('ok', data.message);
      await openModel(selected);
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  // The plan asked for by the arriving link, once openModel has set the model and its environment.
  useEffect(() => {
    if (!pendingPlan || !selected || !environment || objects.length === 0) return;
    setPendingPlan(false);
    runPlan(false);
  }, [pendingPlan, selected, environment, objects]);

  /**
   * Plans what is on the screen, saved or not, by sending the objects with the request. Planning the
   * stored version would show the cost of NOT making the unsaved change.
   */
  const runPlan = async includeDrops => {
    setBusy('plan');
    try {
      const { data } = await api.post(
        `${API}/api/schema-models/${selected}/preview-plan`,
        { objects },
        { params: { dataSourceId: environment, includeDrops } }
      );
      setPlan({ ...data, stored: null, includeDrops });
      setTab('plan');
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  const reloadPlans = async () => {
    const list = await api.get(`${API}/api/schema-models/${selected}/plans`);
    setPlans(list.data || []);
  };

  const storePlan = async () => {
    if (dirty) {
      // A kept plan is applied later and must trace back to a stored model version.
      say('error', 'Save the model first. A kept plan is applied later, and it has to be' + ' traceable to a version of the model that exists.');
      return;
    }
    setBusy('store');
    try {
      const { data } = await api.post(`${API}/api/schema-models/${selected}/plan`, null, {
        params: { dataSourceId: environment, includeDrops: plan?.includeDrops || false }
      });
      setPlan({ ...data, stored: data.plan, includeDrops: plan?.includeDrops });
      await reloadPlans();
      say('ok', data.message);
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  const applyPlan = async (planUuid, steps) => {
    const destructive = (steps || []).filter(s => s.destructive);
    const confirmations = [];
    for (const step of destructive) {
      // The concrete way back for THIS step, shown where the name is typed.
      const back = (plan?.reverse?.steps || []).find(r => r.undoes === step.description);
      const wayBack = !back
        ? 'There is no reverse step for this - the way back is a restore' + ' from backup.'
        : back.verdict === 'REVERSIBLE'
          ? `The way back: ${back.reading}`
          : `NOT REVERSIBLE FROM HERE. ${back.reading}` + (back.loses ? `\n\nWhat does not come back: ${back.loses}.` : '');

      const typed = await ask({
        title: step.description,
        message: 'This destroys data and nothing in the plan can put it back.',
        detail: `${step.cost}\n\n${wayBack}\n\n${(step.statements || []).join('\n')}`,
        mustEqual: step.confirmBy,
        danger: true,
        confirmText: 'Confirm this one'
      });
      if (typed !== step.confirmBy) {
        say('error', 'Not applied - nothing was confirmed.');
        return;
      }
      confirmations.push(step.confirmBy);
    }
    const ok = await confirm({
      title: 'Apply this plan?',
      message:
        `${steps.length} step(s) run against ${plan?.dataSource || 'the environment'}.` +
        ' The starting state is checked again first, and the run is recorded step by step.',
      confirmText: 'Apply'
    });
    if (!ok) return;

    setBusy('apply');
    try {
      const note = await ask({
        title: 'Apply the plan',
        message: 'Kept with the run, beside who applied it and what each step did.',
        placeholder: 'why now',
        confirmText: 'Apply'
      });
      if (note === null) {
        setBusy('');
        return;
      }
      const { data } = await api.post(`${API}/api/schema-models/plans/${planUuid}/apply`, { confirm: confirmations, resume: false, note });
      say(data.outcome === 'DONE' ? 'ok' : 'error', data.message);
      await reloadPlans();
      await runPlan(plan?.includeDrops || false);
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  const runDrift = async () => {
    setBusy('drift');
    try {
      const { data } = await api.get(`${API}/api/schema-models/${selected}/drift`, { params: { dataSourceId: environment } });
      setDrift(data);
      setTab('drift');
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  const acknowledge = async finding => {
    const reason = await ask({
      title: `Why is ${finding.name} allowed to be there?`,
      message: 'A reason is required. Without one this only silences the report, and the next' + ' person has to work out why it is here.',
      detail: finding.there || finding.here || '',
      placeholder: 'because…',
      confirmText: 'Record it'
    });
    if (!reason) return;
    try {
      const objectKey = `${finding.kind}:${finding.name.toLowerCase()}`;
      const { data } = await api.post(`${API}/api/schema-models/${selected}/acknowledge`, { objectKey, reason });
      say('ok', data.message);
      await runDrift();
    } catch (e) {
      say('error', readError(e));
    }
  };

  const adopt = async () => {
    const id = await ask({
      title: 'Adopt a schema',
      message: 'Which data source should be read? The model comes back as what is there -' + ' including anything somebody added by hand.',
      detail: dataSources.map(d => `${d.id} - ${d.name} (${d.schema || 'default schema'})`).join('\n'),
      placeholder: 'data source id',
      confirmText: 'Read it'
    });
    if (!id) return;
    const name = await ask({ title: 'Call the model what?', placeholder: 'name', confirmText: 'Adopt' });
    if (name === null) return;
    setBusy('adopt');
    try {
      const { data } = await api.post(`${API}/api/schema-models/adopt/${id}`, null, { params: { name } });
      say('ok', data.message);
      await load();
      await openModel(data.uuid);
    } catch (e) {
      say('error', readError(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="data-management-stack">
      {dialog}
      <PageHeader
        title="Schema modelling"
        description="Describe the schema you want, then ask an environment what getting there would cost. Editing a model changes no database - only applying a plan does, and a plan belongs to one environment and one starting state."
        count={models.length}
      >
        <button type="button" onClick={adopt} disabled={busy === 'adopt'} className="cx-btn cx-btn--primary">
          {busy === 'adopt' ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Adopt a schema
        </button>
      </PageHeader>

      {message && (
        <div
          className={`data-management-notice ${message.tone === 'ok' ? '' : 'data-management-notice--error'}`}
          role={message.tone === 'ok' ? 'status' : 'alert'}
        >
          {message.tone === 'ok' ? (
            <Check size={14} style={{ color: 'var(--cs-ok, #0f9960)' }} aria-hidden="true" />
          ) : (
            <AlertTriangle size={14} aria-hidden="true" />
          )}
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="cx-btn cx-btn--icon ml-auto"
            style={{ width: 20, height: 20, border: 0 }}
            aria-label="Dismiss"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="data-management-split">
        <ModelListSidebar models={models} selected={selected} onOpen={openModel} />

        <main className="data-management-stack" style={{ minWidth: 0 }}>
          {!model && (
            <div className="cx-table-card data-management-empty">
              <div className="data-management-empty__title">No model open</div>
              <div className="data-management-empty__text">Pick a model, or adopt a schema to make one.</div>
            </div>
          )}

          {model && (
            <>
              <ModelActionBar
                model={model}
                objectCount={objects.length}
                dirty={dirty}
                dataSources={dataSources}
                environment={environment}
                onEnvironment={value => {
                  setEnvironment(value);
                  setPlan(null);
                  setDrift(null);
                }}
                busy={busy}
                onDrift={runDrift}
                onPlan={runPlan}
                onSave={save}
                tab={tab}
                onTab={setTab}
              />

              {tab === 'model' && (
                <ModelEditor
                  tables={tables}
                  others={others}
                  dragged={dragged}
                  setDragged={setDragged}
                  dropOn={dropOn}
                  addTable={addTable}
                  addColumn={addColumn}
                  editColumn={editColumn}
                  removeObject={removeObject}
                  setPolicy={setPolicy}
                />
              )}

              {tab === 'plan' && <PlanView plan={plan} busy={busy} onPlan={runPlan} onStore={storePlan} onApply={applyPlan} />}

              {tab === 'drift' && <DriftView drift={drift} onAcknowledge={acknowledge} />}

              {tab === 'history' && <HistoryView plans={plans} versions={model.versions || []} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
