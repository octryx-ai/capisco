import React, { useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { useBindingContext } from '../../utils/binding';
import { resolveI18n } from '../../utils/textResolve';
import { useAppBuilderStore } from '../../store';
import { initialParameterValues, parseParameters, validateParameterValues, type ParameterDefinition } from './schema';
import { ParameterSchemaEditor } from './ParameterSchemaEditor';
import './parameterform.css';

const STATE = /^[A-Za-z][A-Za-z0-9_]{0,64}$/;
const safeState = (value: unknown) =>
  typeof value === 'string' && STATE.test(value) && !['constructor', 'prototype', '__proto__'].includes(value) ? value : '';

/** Input-only: action execution, confirmation, idempotency and authorization stay in the normal Button/ServerAction. */
export function ParameterFormComponent({ component, editMode }: ComponentRenderProps) {
  const { t } = useTranslation();
  const p = component.properties || {};
  const query = usePageQuery(p.queryName);
  const { params } = useBindingContext();
  const editor = p.mode === 'schema';
  const name = safeState(p.stateName) || `parameters_${component.id.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 45)}`;
  const selection = String(params[p.selectionParam || 'jobId'] || '');
  const matches = query.data.filter(row => String(row?.[p.idField || 'jobId']) === selection);
  const row = matches.length === 1 ? matches[0] : null;
  const source = p.queryName ? row?.[p.schemaField || 'parameterSchema'] : p.schema || '[]';
  const parsed = useMemo(() => parseParameters(source), [source]);
  const contextKey = JSON.stringify([p.queryName ? selection : null, row?.[p.revisionField || 'revision'], source, p.resetKey]);
  const [draft, setDraft] = useState<{ key: string; values: Record<string, string> }>({ key: '', values: {} });
  const [schemaDraft, setSchemaDraft] = useState<{ key: string; fields: ParameterDefinition[] }>({ key: '', fields: [] });
  const values = draft.key === contextKey ? draft.values : initialParameterValues(parsed || []);
  const fields = editor ? (schemaDraft.key === contextKey ? schemaDraft.fields : parsed || []) : parsed || [];
  const checked = validateParameterValues(fields, values);
  // An empty editing scaffold is not proof that a malformed source declared no parameters.
  const checkedSchema = editor && schemaDraft.key === contextKey ? parseParameters(fields) : parsed;
  const loading = !!p.queryName && query.loading;
  const missing = !!p.queryName && (!selection || matches.length !== 1);
  const staleRevision = !!p.queryName && (!Number.isSafeInteger(row?.[p.revisionField || 'revision']) || row[p.revisionField || 'revision'] <= 0);
  const permissionDenied = !!p.queryName && !!row && ((!!p.enabledField && row[p.enabledField] !== true) || (!!p.canRunField && row[p.canRunField] !== true));
  const unavailable = loading || missing || !!query.error || (!!p.queryName && (!query.exists || query.truncated || staleRevision)) || permissionDenied;
  const valid = !editMode && !unavailable && checkedSchema !== null && (editor || checked.valid);
  const output = valid ? (editor ? JSON.stringify(checkedSchema) : checked.json) : '';
  // Publication changes only on semantic values. Clearing validity precedes rerendered action buttons.
  useLayoutEffect(() => {
    if (editMode) return;
    const w = window as any;
    w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [name]: output, [component.id]: output };
    w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [name]: output, [component.id]: output };
    const store = useAppBuilderStore.getState();
    if (store.variables[`${name}Valid`] !== valid) store.setGlobalVariable(`${name}Valid`, valid);
    document.dispatchEvent(new CustomEvent('appbuilder-input-changed', { detail: { componentId: component.id, name, value: output } }));
  }, [name, component.id, output, valid, editMode]);
  useLayoutEffect(
    () => () => {
      if (editMode) return;
      const w = window as any;
      for (const key of ['appBuilderInputs', 'appBuilderActionInputs']) {
        if (w[key]) {
          delete w[key][name];
          delete w[key][component.id];
        }
      }
      useAppBuilderStore.getState().deleteGlobalVariable(`${name}Valid`);
    },
    [name, component.id, editMode]
  );
  const notice = loading
    ? 'loading'
    : query.error
      ? 'loadFailed'
      : missing || staleRevision
        ? 'selectJob'
        : permissionDenied
          ? p.enabledField && row?.[p.enabledField] !== true
            ? 'disabled'
            : 'denied'
          : checkedSchema === null
            ? 'schemaInvalid'
            : !!p.queryName && (query.truncated || !query.exists)
              ? 'incomplete'
              : '';
  // A required input that nobody touched yet is not an error: it is marked once it was edited or left
  const [touched, setTouched] = useState<{ key: string; names: string[] }>({ key: '', names: [] });
  const touchedNames = touched.key === contextKey ? touched.names : [];
  const touch = (field: string) =>
    !touchedNames.includes(field) && setTouched({ key: contextKey, names: [...touchedNames, field] });
  const update = (field: string, value: string) => {
    setDraft({ key: contextKey, values: { ...values, [field]: value } });
    touch(field);
  };
  const prefix = `parameter-${component.id}`;
  return (
    <section className="apb-parameter-form" aria-label={resolveI18n(p.label, t) || t('parameterform.title')}>
      {p.label && <strong>{resolveI18n(p.label, t)}</strong>}
      {notice && (
        <p className="apb-parameter-notice" role="status">
          {t(`parameterform.${notice}`)}
        </p>
      )}
      {editor ? (
        <>
          <ParameterSchemaEditor fields={fields} disabled={editMode || unavailable} onChange={next => setSchemaDraft({ key: contextKey, fields: next })} />
        </>
      ) : (
        !notice && (
          <div className="apb-parameter-grid">
            {fields.map(field => {
              const found = checked.issues[field.name];
              const issue = found === 'required' && !touchedNames.includes(field.name) ? undefined : found;
              const id = `${prefix}-${field.name}`;
              const common = {
                id,
                value: values[field.name] ?? '',
                required: field.required,
                disabled: editMode || unavailable,
                'aria-invalid': !!issue,
                'aria-describedby': issue ? `${id}-error` : undefined,
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => update(field.name, event.target.value),
                onBlur: () => touch(field.name)
              };
              return (
                <div key={field.name}>
                  <label htmlFor={id}>
                    {resolveI18n(field.label, t)}
                    {field.required ? ' *' : ''}
                  </label>
                  {field.type === 'boolean' || field.type === 'enum' ? (
                    <select {...common}>
                      <option value="">{t('parameterform.choose')}</option>
                      {(field.type === 'boolean' ? ['true', 'false'] : field.options || []).map(option => (
                        <option key={option} value={option}>
                          {field.type === 'boolean' ? t(`parameterform.${option}`) : resolveI18n(option, t)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      {...common}
                      type={field.type === 'string' ? 'text' : 'number'}
                      step={field.type === 'integer' ? '1' : 'any'}
                      maxLength={field.type === 'string' ? (field.maxLength ?? 200) : undefined}
                    />
                  )}
                  {issue && (
                    <small id={`${id}-error`} className="apb-parameter-error">
                      {t(`parameterform.error.${issue}`, { max: field.maxLength ?? 200 })}
                    </small>
                  )}
                </div>
              );
            })}
            {!fields.length && <p className="apb-parameter-notice">{t('parameterform.noParameters')}</p>}
          </div>
        )
      )}
      {!notice && !valid && !editor && !editMode && <p className="apb-parameter-notice">{t('parameterform.complete')}</p>}
    </section>
  );
}
