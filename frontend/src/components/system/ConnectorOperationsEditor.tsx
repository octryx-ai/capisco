import React from 'react';
import { blankOperation, editorError, pairLines, pairsOf, toDraftOperation, toServerOperation } from './connectorModel';
import type { Draft, FixedOperation, ImportPreview, Kind, OperationDraft } from './connectorModel';
import type { TFunc } from '../../utils/translateFunction';

type ConnectorOperationsEditorProps = {
  t: TFunc;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft | null>>;
  busy: boolean;
  fixedOf: (type: string) => FixedOperation[];
  rawMode: boolean;
  setRawMode: (value: boolean) => void;
  raw: string;
  setRaw: (value: string) => void;
  setNotice: (value: string) => void;
  importOpen: boolean;
  setImportOpen: (value: boolean) => void;
  preview: ImportPreview | null;
  setPreview: (value: ImportPreview | null) => void;
  specText: string;
  setSpecText: (value: string) => void;
  specPath: string;
  setSpecPath: (value: string) => void;
  chosen: string[];
  setChosen: (value: string[]) => void;
  loadSpec: () => void;
  readFile: (file: File | undefined) => void;
  takeOver: () => void;
  updateOp: (index: number, change: Partial<OperationDraft>) => void;
};

/** The operations of a connector draft: switches for a type's fixed operations, or the editable list with raw JSON mode and OpenAPI import. */
export function ConnectorOperationsEditor({
  t,
  draft,
  setDraft,
  busy,
  fixedOf,
  rawMode,
  setRawMode,
  raw,
  setRaw,
  setNotice,
  importOpen,
  setImportOpen,
  preview,
  setPreview,
  specText,
  setSpecText,
  specPath,
  setSpecPath,
  chosen,
  setChosen,
  loadSpec,
  readFile,
  takeOver,
  updateOp
}: ConnectorOperationsEditorProps) {
  return (
    <>
      {fixedOf(draft.connector).length > 0 ? (
        <fieldset className="apb-control-card" aria-label={t('serviceIntegrations.switchOn', { defaultValue: 'Switch operations on' })}>
          <h4>{t('serviceIntegrations.operations', { defaultValue: 'Operations' })}</h4>
          <p className="apb-control-muted">
            {t('serviceIntegrations.fixedHint', {
              defaultValue: 'This type brings its own operations; switch them on here. Writing operations are limited to the write roles.'
            })}
          </p>
          {fixedOf(draft.connector).map(o => (
            <label key={o.id}>
              <span>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={draft.enabled.includes(o.id)}
                  onChange={e => setDraft({ ...draft, enabled: e.target.checked ? [...draft.enabled, o.id] : draft.enabled.filter(x => x !== o.id) })}
                />{' '}
                {o.label}{' '}
                <span className="apb-control-muted">
                  ({o.id} ·{' '}
                  {o.kind === 'READ'
                    ? t('serviceIntegrations.kindRead', { defaultValue: 'read' })
                    : t('serviceIntegrations.kindWrite', { defaultValue: 'write' })}
                  )
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <>
          <div className="apb-control-section-head">
            <h4>{t('serviceIntegrations.operations', { defaultValue: 'Operations' })}</h4>
            <button
              disabled={busy}
              onClick={() => {
                setImportOpen(!importOpen);
                setPreview(null);
              }}
            >
              {t('serviceIntegrations.importOpenapi', { defaultValue: 'Import from OpenAPI' })}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                try {
                  if (!rawMode) {
                    setRaw(
                      JSON.stringify(
                        draft.operations.map(o => {
                          try {
                            return toServerOperation(o);
                          } catch {
                            return toServerOperation({ ...o, body: '' });
                          }
                        }),
                        null,
                        2
                      )
                    );
                    setRawMode(true);
                  } else {
                    setDraft({ ...draft, operations: (JSON.parse(raw) as Record<string, unknown>[]).map(toDraftOperation) });
                    setRawMode(false);
                  }
                } catch (error) {
                  setNotice(editorError(error, t));
                }
              }}
            >
              {rawMode ? t('serviceIntegrations.form', { defaultValue: 'Form' }) : 'JSON'}
            </button>
          </div>
          {importOpen && (
            <div className="apb-control-card" aria-label={t('serviceIntegrations.openapiImport', { defaultValue: 'OpenAPI import' })}>
              <p className="apb-control-muted">
                {t('serviceIntegrations.openapiHint', {
                  defaultValue:
                    'Paste an OpenAPI 3 document (JSON or YAML, at most 1 MiB) or pick a file - or leave it empty and load it through the selected service connection. Nothing is saved before you review and save the operations.'
                })}
              </p>
              <label>
                {t('serviceIntegrations.document', { defaultValue: 'Document' })}
                <textarea
                  aria-label={t('serviceIntegrations.openapiDocument', { defaultValue: 'OpenAPI document' })}
                  rows={6}
                  className="w-full font-mono text-xs"
                  disabled={busy}
                  value={specText}
                  onChange={e => setSpecText(e.target.value)}
                />
              </label>
              <div className="apb-control-fields">
                <label>
                  {t('serviceIntegrations.file', { defaultValue: 'File' })}
                  <input
                    type="file"
                    accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
                    disabled={busy}
                    onChange={e => readFile(e.target.files?.[0])}
                  />
                </label>
                <label>
                  {t('serviceIntegrations.specPath', { defaultValue: 'Or path through the service connection (e.g. /openapi.json)' })}
                  <input value={specPath} disabled={busy || !!specText.trim()} onChange={e => setSpecPath(e.target.value)} placeholder="/openapi.json" />
                </label>
              </div>
              <button disabled={busy || (!specText.trim() && (!specPath.trim() || !draft.serviceConnection))} onClick={loadSpec}>
                {t('props.common.preview', { defaultValue: 'Preview' })}
              </button>
              {preview && (
                <>
                  <p className="apb-control-muted">
                    {preview.title} {preview.version}
                    {preview.basePath ? ` · ${t('serviceIntegrations.pathPrefix', { defaultValue: 'path prefix {{path}}', path: preview.basePath })}` : ''}
                  </p>
                  {preview.warnings.map((w, i) => (
                    <p key={i} className="apb-control-muted">
                      {w}
                    </p>
                  ))}
                  <div className="cx-table-card">
                    <table className="cx-table">
                      <caption className="sr-only">{t('serviceIntegrations.operationsFound', { defaultValue: 'Operations found' })}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{t('serviceIntegrations.take', { defaultValue: 'Take' })}</th>
                          <th scope="col">{t('serviceConnections.typed.identifier', { defaultValue: 'Identifier' })}</th>
                          <th scope="col">{t('serviceIntegrations.call', { defaultValue: 'Call' })}</th>
                          <th scope="col">{t('serviceIntegrations.notes', { defaultValue: 'Notes' })}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.operations.map(o => (
                          <tr key={o.id}>
                            <td>
                              <input
                                type="checkbox"
                                aria-label={o.id}
                                disabled={!o.importable || busy}
                                checked={o.importable && chosen.includes(o.id)}
                                onChange={e => setChosen(e.target.checked ? [...chosen, o.id] : chosen.filter(x => x !== o.id))}
                              />
                            </td>
                            <td>
                              <span className="cx-table__name">{o.id}</span>
                              <div className="cx-table__desc">
                                {o.summary ||
                                  (o.kind === 'READ'
                                    ? t('serviceIntegrations.kindRead', { defaultValue: 'read' })
                                    : t('serviceIntegrations.kindWrite', { defaultValue: 'write' }))}
                              </div>
                            </td>
                            <td>
                              {o.method} {o.path}
                            </td>
                            <td>{o.warnings.join(' · ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button className="apb-control-primary" disabled={busy || !chosen.length} onClick={takeOver}>
                    {t('serviceIntegrations.addToEditor', { defaultValue: 'Add to the editor' })}
                  </button>
                </>
              )}
            </div>
          )}
          {rawMode ? (
            <textarea
              aria-label={t('serviceIntegrations.operationsJson', { defaultValue: 'Operations as JSON' })}
              rows={16}
              className="w-full font-mono text-xs"
              value={raw}
              onChange={e => setRaw(e.target.value)}
            />
          ) : (
            draft.operations.map((op, index) => (
              <fieldset
                key={index}
                className="apb-control-card"
                aria-label={t('serviceIntegrations.operationNumber', { defaultValue: 'Operation {{number}}', number: index + 1 })}
              >
                <div className="apb-control-fields">
                  <label>
                    {t('serviceConnections.typed.identifier', { defaultValue: 'Identifier' })}
                    <input value={op.id} disabled={busy} onChange={e => updateOp(index, { id: e.target.value })} placeholder="experiments" />
                  </label>
                  <label>
                    {t('serviceIntegrations.kind', { defaultValue: 'Kind' })}
                    <select
                      value={op.kind}
                      disabled={busy}
                      onChange={e => updateOp(index, { kind: e.target.value as Kind, method: e.target.value === 'READ' ? 'GET' : 'POST' })}
                    >
                      <option value="READ">{t('serviceIntegrations.read', { defaultValue: 'Read' })}</option>
                      <option value="WRITE">{t('serviceIntegrations.write', { defaultValue: 'Write' })}</option>
                    </select>
                  </label>
                  <label>
                    {t('serviceIntegrations.method', { defaultValue: 'Method' })}
                    <select value={op.method} disabled={busy || op.kind === 'READ'} onChange={e => updateOp(index, { method: e.target.value })}>
                      {(op.kind === 'READ' ? ['GET'] : ['POST', 'PUT', 'PATCH', 'DELETE']).map(m => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t('serviceIntegrations.path', { defaultValue: 'Path (e.g. /items/{key})' })}
                    <input value={op.path} disabled={busy} onChange={e => updateOp(index, { path: e.target.value })} />
                  </label>
                  <label>
                    {t('serviceIntegrations.label', { defaultValue: 'Label (English text or translation key)' })}
                    <input value={op.label} disabled={busy} onChange={e => updateOp(index, { label: e.target.value })} />
                  </label>
                  <label>
                    {t('serviceIntegrations.query', { defaultValue: 'Query (name=value per line, {param} allowed)' })}
                    <textarea
                      rows={2}
                      disabled={busy}
                      value={pairLines(op.query)}
                      onChange={e => updateOp(index, { query: pairsOf(e.target.value) })}
                    />
                  </label>
                  <label>
                    {t('serviceIntegrations.headers', { defaultValue: 'Headers (name=value per line, {param} allowed, e.g. Idempotency-Key={key})' })}
                    <textarea
                      rows={2}
                      disabled={busy}
                      value={pairLines(op.headers || [])}
                      onChange={e => updateOp(index, { headers: pairsOf(e.target.value) })}
                    />
                  </label>
                  <label>
                    {t('serviceIntegrations.params', { defaultValue: 'Parameters (name;required;pattern per line)' })}
                    <textarea
                      rows={2}
                      disabled={busy}
                      value={op.params.map(p => [p.name, p.required ? 'required' : '', p.pattern].join(';').replace(/;+$/, '')).join('\n')}
                      onChange={e =>
                        updateOp(index, {
                          params: e.target.value.split('\n').map(line => {
                            const [name = '', required = '', ...pattern] = line.split(';');
                            const old = op.params.find(p => p.name === name.trim());
                            return {
                              name,
                              required: /^(isRequired|required|true|x|yes)$/i.test(required.trim()),
                              pattern: pattern.join(';'),
                              label: old?.label || '',
                              type: old?.type || '',
                              extra: old?.extra
                            };
                          })
                        })
                      }
                    />
                  </label>
                  <label>
                    {t('serviceIntegrations.paramTypes', { defaultValue: 'Value types (name=integer, number or boolean per line; others are text)' })}
                    <textarea
                      rows={2}
                      disabled={busy}
                      value={op.paramTypes || ''}
                      onChange={e => updateOp(index, { paramTypes: e.target.value })}
                    />
                  </label>
                  {op.kind === 'READ' ? (
                    <>
                      <label>
                        {t('serviceIntegrations.rows', { defaultValue: 'Rows (JSON pointer, e.g. /items)' })}
                        <input value={op.rows} disabled={busy} onChange={e => updateOp(index, { rows: e.target.value })} />
                      </label>
                      <div>
                        <label>
                          {t('serviceIntegrations.responseChecks', { defaultValue: 'Response checks (JSON)' })}
                          <textarea
                            rows={3}
                            className="font-mono"
                            disabled={busy}
                            value={op.responseChecks}
                            aria-describedby={`connector-response-checks-help-${index}`}
                            onChange={e => updateOp(index, { responseChecks: e.target.value })}
                          />
                        </label>
                        <small id={`connector-response-checks-help-${index}`} className="apb-control-muted">
                          {t('serviceIntegrations.responseChecksHelp', {
                            defaultValue:
                              'JSON pointer → expected value, e.g. {"/status":"READY","/has_more":false}. Only matching responses return data. Empty = no checks.'
                          })}
                        </small>
                      </div>
                      <label>
                        {t('serviceIntegrations.columns', {
                          defaultValue: 'Columns (name;pointer;type per line, type = string|number|bool|timestamp|json)'
                        })}
                        <textarea
                          rows={3}
                          disabled={busy}
                          value={op.columns.map(c => [c.name, c.pointer, c.type === 'string' ? '' : c.type].join(';').replace(/;+$/, '')).join('\n')}
                          onChange={e =>
                            updateOp(index, {
                              columns: e.target.value.split('\n').map(line => {
                                const [name = '', pointer = '', type = ''] = line.split(';');
                                const old = op.columns.find(c => c.name === name.trim());
                                return { name, pointer, type: type.trim() || 'string', label: old?.label || '' };
                              })
                            })
                          }
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        {t('serviceIntegrations.body', { defaultValue: 'Body (JSON, {param} in strings)' })}
                        <textarea rows={3} className="font-mono" disabled={busy} value={op.body} onChange={e => updateOp(index, { body: e.target.value })} />
                      </label>
                      <label>
                        {t('serviceIntegrations.result', { defaultValue: 'Result (name=pointer per line)' })}
                        <textarea
                          rows={2}
                          disabled={busy}
                          value={pairLines(op.result)}
                          onChange={e => updateOp(index, { result: pairsOf(e.target.value) })}
                        />
                      </label>
                    </>
                  )}
                </div>
                <button
                  disabled={busy || draft.operations.length < 2}
                  onClick={() => setDraft({ ...draft, operations: draft.operations.filter((_, i) => i !== index) })}
                >
                  {t('serviceIntegrations.removeOperation', { defaultValue: 'Remove operation' })}
                </button>
              </fieldset>
            ))
          )}
          {!rawMode && (
            <button disabled={busy} onClick={() => setDraft({ ...draft, operations: [...draft.operations, blankOperation()] })}>
              {t('serviceIntegrations.addOperation', { defaultValue: 'Add operation' })}
            </button>
          )}
        </>
      )}
    </>
  );
}
