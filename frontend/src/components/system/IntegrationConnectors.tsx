import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plug, Plus, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import '../ui/capisco.css';
import '../ui/capisco-forms.css';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import './connectors.css';
import {
  MESSAGES,
  MAX_SPEC_BYTES,
  blankOperation,
  fresh,
  mergeImported,
  text,
  toDraftOperation,
  editorError,
  toServerOperation,
  roles,
  labelText
} from './connectorModel';
import type { OperationDraft, Definition, Draft, FixedOperation, Catalogue, ImportPreview, ServiceConnection, TestResult } from './connectorModel';
import { ConnectorTestPanel } from './ConnectorTestPanel';
import { ConnectorOperationsEditor } from './ConnectorOperationsEditor';
import { ConnectorTable } from './ConnectorTable';
export { MAX_SPEC_BYTES, labelText, mergeImported, toDraftOperation, toServerOperation } from './connectorModel';
export type { OperationDraft } from './connectorModel';

/** Connectors attach operations to an existing service connection for use by Builder or workflows. The installation controls allowed destinations. */

export function IntegrationConnectors({ language }: { language: string }) {
  const { i18n } = useTranslation();
  // Texts follow the language handed in (the page passes the user's language); keys missing there fall back to English.
  const t = useMemo(() => i18n.getFixedT(language), [i18n, language]);
  // A connector label is English text or an i18n key; a key is shown in the reader's language when the translation store knows it.
  const label = (item: { label: string }) => labelText(t, item.label);
  const auth = useAuth();
  // Kept in a ref: the page must not reload because the auth helpers are recreated on a render.
  const authRef = useRef(auth);
  authRef.current = auth;
  const confirm = useConfirm();
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [connections, setConnections] = useState<ServiceConnection[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rawMode, setRawMode] = useState(false);
  const [raw, setRaw] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [testOp, setTestOp] = useState<string>('');
  const [testParams, setTestParams] = useState<Record<string, string>>({});
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [specText, setSpecText] = useState('');
  const [specPath, setSpecPath] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);

  const api = useCallback(
    async (path: string, init?: RequestInit) => {
      const response = await fetch(`${authRef.current.getBackendUrl()}/api${path}`, {
        ...init,
        headers: { ...authRef.current.getApiHeaders(), ...(init?.body ? { 'Content-Type': 'application/json' } : {}) }
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = MESSAGES[body?.error] ? MESSAGES[body.error](t) : '';
        throw new Error([message, body?.message].filter(Boolean).join(' ') || t('serviceIntegrations.actionFailed', { defaultValue: 'Action failed.' }));
      }
      return body;
    },
    [t]
  );

  const load = useCallback(async () => {
    try {
      const [defs, cat, conns] = await Promise.all([api('/connectors/definitions'), api('/connectors'), api('/service-connections')]);
      setDefinitions(defs);
      setCatalogue(cat);
      setConnections(conns);
    } catch (error) {
      setNotice((error as Error).message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const edit = (d: Definition) => {
    setDraft({
      targetRef: d.targetRef,
      connector: d.connector,
      label: d.label,
      serviceConnection: d.serviceConnection,
      readRoles: d.readRoles.join(', '),
      writeRoles: d.writeRoles.join(', '),
      active: d.active,
      revision: d.revision,
      operations: d.operations.map(toDraftOperation),
      enabled: d.operations.map(o => text(o.id))
    });
    setRawMode(false);
    setNotice('');
    setTestResult(null);
    setTestOp('');
    setImportOpen(false);
    setPreview(null);
  };

  const operationsForSave = (): Record<string, unknown>[] => {
    if (rawMode) {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error(t('serviceIntegrations.operationsNotList', { defaultValue: 'Operations must be a JSON list.' }));
      return parsed;
    }
    if (fixedOf(draft!.connector).length) return draft!.enabled.map(id => ({ id }));
    return draft!.operations.map(toServerOperation);
  };

  const save = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const operations = operationsForSave();
      const saved: Definition = await api(`/connectors/definitions/${encodeURIComponent(draft.targetRef.trim())}`, {
        method: 'PUT',
        body: JSON.stringify({
          connector: draft.connector,
          label: draft.label,
          serviceConnection: draft.serviceConnection,
          operations,
          readRoles: roles(draft.readRoles),
          writeRoles: roles(draft.writeRoles),
          active: draft.active,
          expectedRevision: draft.revision
        })
      });
      edit(saved);
      setNotice(
        t('serviceIntegrations.saved', {
          defaultValue: 'Saved (revision {{revision}}). The operations are available in the Builder and in workflows right away.',
          revision: saved.revision
        })
      );
      load();
    } catch (error) {
      setNotice(editorError(error, t));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (d: Definition) => {
    if (
      busy ||
      !(await confirm({
        message: t('serviceIntegrations.removeConfirm', {
          defaultValue: 'Remove connector "{{name}}"? Pages and workflows using it will fail afterwards. The service connection stays.',
          name: d.targetRef
        }),
        danger: true
      }))
    )
      return;
    setBusy(true);
    setNotice('');
    try {
      await api(`/connectors/definitions/${encodeURIComponent(d.targetRef)}?expectedRevision=${d.revision}`, { method: 'DELETE' });
      if (draft?.targetRef === d.targetRef) setDraft(null);
      setNotice(t('serviceIntegrations.removed', { defaultValue: 'Connector removed.' }));
      load();
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const runTest = async () => {
    if (!testOp || busy) return;
    setBusy(true);
    setTestResult(null);
    setNotice('');
    try {
      const params = Object.fromEntries(Object.entries(testParams).filter(([, v]) => v !== ''));
      setTestResult(await api('/connectors/test', { method: 'POST', body: JSON.stringify({ operation: testOp, params, limit: 10 }) }));
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const loadSpec = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setNotice('');
    setPreview(null);
    try {
      const fromConnection = !specText.trim();
      const result: ImportPreview = await api('/connectors/openapi/preview', {
        method: 'POST',
        body: JSON.stringify(fromConnection ? { serviceConnection: draft.serviceConnection, specPath: specPath.trim() } : { spec: specText })
      });
      setPreview(result);
      setChosen(result.operations.filter(o => o.importable).map(o => o.id));
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_SPEC_BYTES) {
      setNotice(MESSAGES['connectorAdmin.openapiTooLarge'](t));
      return;
    }
    file
      .text()
      .then(setSpecText)
      .catch(() => setNotice(t('serviceIntegrations.fileUnreadable', { defaultValue: 'The file could not be read.' })));
  };

  const takeOver = () => {
    if (!draft || !preview) return;
    const picked = preview.operations.filter(o => o.importable && chosen.includes(o.id)).map(o => o.operation);
    const { operations, skipped } = mergeImported(draft.operations, picked);
    setDraft({ ...draft, operations: operations.length ? operations : [blankOperation()] });
    setRawMode(false);
    setImportOpen(false);
    setPreview(null);
    setNotice(
      t('serviceIntegrations.imported', { defaultValue: '{{number}} operation(s) added - please review and save.', number: picked.length - skipped.length }) +
        (skipped.length ? ' ' + t('serviceIntegrations.importSkipped', { defaultValue: 'Already present, skipped: {{ids}}.', ids: skipped.join(', ') }) : '')
    );
  };

  const updateOp = (index: number, change: Partial<OperationDraft>) =>
    setDraft(current => (current ? { ...current, operations: current.operations.map((o, i) => (i === index ? { ...o, ...change } : o)) } : null));

  const types = catalogue?.connectors || [];
  function fixedOf(type: string): FixedOperation[] {
    return types.find(entry => entry.id === type)?.fixedOperations || [];
  }
  const policy = catalogue?.policy;
  const targetOf = (ref: string) => catalogue?.targets.find(target => target.targetRef === ref);
  const deployment = (catalogue?.targets || []).filter(target => target.source === 'DEPLOYMENT');
  const savedOps = draft && draft.revision > 0 ? (catalogue?.operations || []).filter(o => o.targetRef === draft.targetRef && o.kind === 'READ') : [];
  const chosenTest = savedOps.find(o => o.id === testOp);

  return (
    <section className="apb-control-page" aria-label={t('serviceIntegrations.title', { defaultValue: 'Integrations' })}>
      <header>
        <div>
          <h2 className="apb-control-title">
            <Plug size={22} />
            {t('serviceIntegrations.title', { defaultValue: 'Integrations' })}
          </h2>
          <p className="apb-control-muted">
            {t('serviceIntegrations.subtitle', {
              defaultValue:
                'Connect services through a service connection. Every operation becomes a Builder data source (read), a page action (write) and a workflow node.'
            })}
          </p>
        </div>
        <div className="apb-control-actions">
          <Button onClick={load} disabled={busy}>
            <RefreshCw size={16} />
            {t('common.refresh', { defaultValue: 'Refresh' })}
          </Button>
          <Button
            kind="primary"
            disabled={busy}
            onClick={() => {
              setDraft(fresh());
              setRawMode(false);
              setNotice('');
              setTestResult(null);
            }}
          >
            <Plus size={16} />
            {t('serviceConnections.typed.add', { defaultValue: 'Add connector' })}
          </Button>
        </div>
      </header>
      {policy && (
        <p className="apb-control-muted" data-testid="connector-policy">
          {t('serviceIntegrations.policy', {
            defaultValue: 'Policy of this installation: {{mode}}',
            mode: policy.allowExternal
              ? t('serviceIntegrations.policyExternal', { defaultValue: 'external https targets allowed' })
              : t('serviceIntegrations.policyInternal', { defaultValue: 'cluster-internal targets only' })
          })}
          {policy.allowedHosts.length
            ? ` · ${t('serviceIntegrations.policyOnly', { defaultValue: 'only {{hosts}}', hosts: policy.allowedHosts.join(', ') })}`
            : ''}
          {policy.loopbackHosts?.length
            ? ` · ${t('serviceIntegrations.policyLoopback', { defaultValue: 'loopback {{hosts}}', hosts: policy.loopbackHosts.join(', ') })}`
            : ''}
          {policy.deniedHosts.length
            ? ` · ${t('serviceIntegrations.policyExcluded', { defaultValue: 'excluded {{hosts}}', hosts: policy.deniedHosts.join(', ') })}`
            : ''}
        </p>
      )}
      {notice && (
        <p role="status" className="apb-control-notice">
          {notice}
        </p>
      )}
      <ConnectorTable
        t={t}
        busy={busy}
        catalogue={catalogue}
        definitions={definitions}
        deployment={deployment}
        targetOf={targetOf}
        label={label}
        edit={edit}
        remove={remove}
      />
      {!definitions.length && !deployment.length && (
        <div className="apb-control-empty">
          <h3>{t('serviceIntegrations.emptyTitle', { defaultValue: 'No connectors yet' })}</h3>
          <p>
            {t('serviceIntegrations.emptyText', {
              defaultValue: 'First store the service address and login under "HTTP connections", then describe its operations here.'
            })}
          </p>
        </div>
      )}

      {draft && (
        <article className="apb-control-card" aria-label={t('serviceIntegrations.edit', { defaultValue: 'Edit connector' })}>
          <div className="apb-control-section-head">
            <h3>{draft.revision ? `${draft.targetRef} · v${draft.revision}` : t('serviceIntegrations.new', { defaultValue: 'New connector' })}</h3>
            <button disabled={busy} onClick={() => setDraft(null)}>
              {t('common.close', { defaultValue: 'Close' })}
            </button>
          </div>
          <div className="apb-control-fields">
            <label>
              {t('serviceIntegrations.technicalName', { defaultValue: 'Name (technical)' })}
              <input
                value={draft.targetRef}
                disabled={draft.revision > 0 || busy}
                maxLength={63}
                onChange={e => setDraft({ ...draft, targetRef: e.target.value })}
                placeholder="tracker"
              />
            </label>
            <label>
              {t('editor.type', { defaultValue: 'Type' })}
              <select
                value={draft.connector}
                disabled={draft.revision > 0 || busy}
                onChange={e =>
                  setDraft({
                    ...draft,
                    connector: e.target.value,
                    enabled: fixedOf(e.target.value)
                      .filter(o => o.kind === 'READ')
                      .map(o => o.id)
                  })
                }
              >
                {(types.length ? types : [{ id: 'rest', label: 'REST (JSON)', authModes: [], fixedOperations: [] }]).map(entry => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('serviceIntegrations.serviceConnection', { defaultValue: 'Service connection' })}
              <select value={draft.serviceConnection} disabled={busy} onChange={e => setDraft({ ...draft, serviceConnection: e.target.value })}>
                <option value="">{t('serviceIntegrations.choose', { defaultValue: 'Choose' })}</option>
                {connections.map(c => (
                  <option key={c.id} value={c.name}>
                    {c.name} · {c.authMode}
                    {c.active ? '' : ` ${t('serviceIntegrations.inactive', { defaultValue: '(inactive)' })}`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('serviceIntegrations.label', { defaultValue: 'Label (English text or translation key)' })}
              <input value={draft.label} disabled={busy} maxLength={200} onChange={e => setDraft({ ...draft, label: e.target.value })} />
            </label>
            <label>
              {t('serviceIntegrations.readRoles', { defaultValue: 'May read (roles, empty = ADMIN only)' })}
              <input value={draft.readRoles} disabled={busy} onChange={e => setDraft({ ...draft, readRoles: e.target.value })} placeholder="USER" />
            </label>
            <label>
              {t('serviceIntegrations.writeRoles', { defaultValue: 'May write (roles, empty = ADMIN only)' })}
              <input value={draft.writeRoles} disabled={busy} onChange={e => setDraft({ ...draft, writeRoles: e.target.value })} />
            </label>
          </div>
          <label>
            <span>
              <input type="checkbox" checked={draft.active} disabled={busy} onChange={e => setDraft({ ...draft, active: e.target.checked })} />{' '}
              {t('serviceConnections.active', { defaultValue: 'Active' })}
            </span>
          </label>
          <ConnectorOperationsEditor
            t={t}
            draft={draft}
            setDraft={setDraft}
            busy={busy}
            fixedOf={fixedOf}
            rawMode={rawMode}
            setRawMode={setRawMode}
            raw={raw}
            setRaw={setRaw}
            setNotice={setNotice}
            importOpen={importOpen}
            setImportOpen={setImportOpen}
            preview={preview}
            setPreview={setPreview}
            specText={specText}
            setSpecText={setSpecText}
            specPath={specPath}
            setSpecPath={setSpecPath}
            chosen={chosen}
            setChosen={setChosen}
            loadSpec={loadSpec}
            readFile={readFile}
            takeOver={takeOver}
            updateOp={updateOp}
          />
          <p className="apb-control-muted">
            {t('serviceIntegrations.addressHint', { defaultValue: 'Address and login live in the service connection and are never stored here.' })}
          </p>
          <div className="apb-control-actions">
            <button className="apb-control-primary" disabled={busy || !draft.targetRef.trim() || !draft.serviceConnection} onClick={save}>
              {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>

          <ConnectorTestPanel
            t={t}
            busy={busy}
            savedOps={savedOps}
            chosenTest={chosenTest}
            testOp={testOp}
            setTestOp={setTestOp}
            testParams={testParams}
            setTestParams={setTestParams}
            testResult={testResult}
            setTestResult={setTestResult}
            runTest={runTest}
          />
        </article>
      )}
    </section>
  );
}
