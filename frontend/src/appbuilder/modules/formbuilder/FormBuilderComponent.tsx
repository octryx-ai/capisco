import { renderFormFieldInput } from './formFieldInput';
import { fieldZone } from './formFieldZone';
import { validateFormValues } from './formValidation';
import { applyWorkflowFormResult, localizeError } from './workflowFormResult';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Send } from 'lucide-react';
import WorkflowService from '../../../services/WorkflowService';
import { useAuth } from '../../../context/AuthContext';
import { ComponentRenderProps } from '../registry';
import { FormFieldDefinition, FormSchema, FormSubmitAction } from './types';
import { parseSchema } from './formBuilderSchema';
import {resolveI18n} from '../../utils/textResolve';
import {usePageQuery} from '../../hooks/usePageData';
import { useBindingContext, getBindingContextSnapshot } from '../../utils/binding';
import { useAppBuilderStore } from '../../store';
import { closeDrawer, useDrawer } from '../../utils/drawerContext';
import {workflowFormContext, initialFormValues, workflowFormSchemaValid, workflowFormOptions, workflowFormSubmitActions} from './workflowFormContext';
import { WorkflowResultDialog } from '../aggrid/components/WorkflowResultDialog';
import {useContentTranslation} from '../../utils/contentTranslation';

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: 'var(--apb-text, #4a5058)',
  marginBottom: '4px'
};

/**
 * FormBuilder: renders a form from the configured schema and sends the entries
 * as input to the bound workflow (executed by the workflow engine). Supports
 * prefill from a page variable and exposes
 * the workflow result optionally as a variable.
 */

export const FormBuilderComponent: React.FC<ComponentRenderProps> = ({
  component,
  editMode,
  onClick
}) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const workflowServiceRef = useRef<WorkflowService | null>(null);
  const [draft, setDraft] = useState<{key: string; scope?:string; values: Record<string, any>}>({key: '', values: {}});
  const submittingRef = useRef(false);
  const submittedKey = useRef<string | null>(null);
  const command = useRef<{signature: string; id: string} | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [workflowResult, setWorkflowResult] = useState<any>(null);

  const schema: FormSchema = useMemo(
    () => parseSchema(String(component.properties?.schema ?? '')) ?? { fields: [] },
    [component.properties?.schema]
  );

  // closeDrawerOnSuccess: an explicit drawer id, or true = the drawer this form sits in.
  const enclosingDrawer = useDrawer();
  const closeSetting = schema.closeDrawerOnSuccess;
  const drawerTarget: string | null = closeSetting === true || closeSetting === 'true'
    ? enclosingDrawer?.id ?? null
    : typeof closeSetting === 'string' && closeSetting.trim() ? closeSetting.trim() : null;
  const cancelText = drawerTarget && typeof schema.cancelLabel === 'string' && schema.cancelLabel.trim()
    ? resolveI18n(schema.cancelLabel, t) : '';

  const query = usePageQuery(schema.context?.queryName);
  const binding = useBindingContext();
  const context = workflowFormContext(schema, query, binding.params, binding.selectionMeta);
  const schemaValid = workflowFormSchemaValid(schema);
  const scopeKey = JSON.stringify([schema, schema.context ? Object.values(schema.context.matchParams || {}).map(param=>binding.params[param]) : null,
    schema.context?.selection ? [binding.selectionMeta?.owner,binding.selectionMeta?.pageId,binding.selectionMeta?.currentPageId,
      binding.selectionMeta?.rows.map(row=>Object.values(schema.context!.selection!.matchFields || {}).map(field=>row?.[field]))] : null]);
  const previousValidContext = useRef<string | null>(null);
  const initial = initialFormValues(schema, context.row, schema.prefillVariable ? (window as any)[schema.prefillVariable] : null);
  const values: Record<string, any> = draft.key === context.key || !context.ready && draft.scope === scopeKey ? draft.values : initial;
  // labelContextField: the label is a value of the context row; without it the field may be hidden (hideWithoutContextLabel)
  const contextLabel = (field: FormFieldDefinition): string => {
    const raw = field.labelContextField ? context.row?.[field.labelContextField] : null;
    return raw === null || raw === undefined ? '' : String(raw).trim();
  };
  const fieldShown = (field: FormFieldDefinition): boolean => !(field.labelContextField && field.hideWithoutContextLabel && !contextLabel(field));
  // translateLabel: context labels in the viewer's language (one batched request for all fields of the form)
  const translatedLabelFields = schema.fields.filter(field => field.labelContextField && field.translateLabel);
  const translatedLabels = useContentTranslation(translatedLabelFields.map(contextLabel), translatedLabelFields.length > 0);
  const shownContextLabel = (field: FormFieldDefinition): string => {
    const i = translatedLabelFields.indexOf(field);
    return i >= 0 ? translatedLabels[i] || contextLabel(field) : contextLabel(field);
  };
  const optionStates = Object.fromEntries(schema.fields.map(field=>[field.id, workflowFormOptions(field, binding.queries, context.row)]));
  const optionsUnavailable = schema.fields.some(field=>!optionStates[field.id].ready);
  const unavailable = !context.ready || !schemaValid || optionsUnavailable || submittedKey.current === context.key;
  const setValues = (next: Record<string, any> | ((previous: Record<string, any>) => Record<string, any>)) => {
    setDraft({key: context.key, scope:scopeKey, values: typeof next === 'function' ? next(values) : next});
  };
  const activeKey = useRef(context.key);
  activeKey.current = context.key;
  useEffect(() => {
    activeKey.current = context.key;
    return () => { activeKey.current = '@unmounted'; };
  }, [context.key]);
  useLayoutEffect(() => {
    command.current=null;submittedKey.current=null;previousValidContext.current=null;
    setDraft({key:'',values:{}});setErrors({});setWorkflowResult(null);
  }, [scopeKey]);
  useLayoutEffect(() => {
    if (context.ready && previousValidContext.current !== context.key) {
      previousValidContext.current=context.key;
      setDraft({key:context.key,scope:scopeKey,values:initial});
    }
    setErrors({});
  }, [context.key]);

  useEffect(() => {
    if (typeof getBackendUrl === 'function' && typeof getApiHeaders === 'function') {
      workflowServiceRef.current = new WorkflowService(getBackendUrl, getApiHeaders);
    }
  }, [getBackendUrl, getApiHeaders]);

  const setValue = (fieldId: string, value: any) => {
    const field = schema.fields.find(f => f.id === fieldId);
    if (!field || field.contextField || field.generated || field.readOnly || unavailable || submittingRef.current) return;
    setValues(prev => ({ ...prev, [fieldId]: value }));
    setErrors(prev => {
      if (!prev[fieldId]) return prev;
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
  };

  const validate = (current: Record<string, any> = values): boolean => {
    const nextErrors = validateFormValues(schema, current, optionStates, fieldShown, t);
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };


  // submitActions: one button per action, each submitting at once with its own fixed values
  const submitActions = workflowFormSubmitActions(schema);
  const handleSubmit = async (action?: FormSubmitAction) => {
    if (editMode) {
      onClick?.();
      return;
    }
    if (submittingRef.current || unavailable) return;
    if (!schema.workflowName && !schema.workflowId) {
      setWorkflowResult({
        success: false,
        message: t('widget.formbuilder.noWorkflow', {
          defaultValue: 'No workflow configured. Please choose one in the properties panel.'
        }),
        workflow: 'Formular',
        errorLevel: 'warning'
      });
      return;
    }
    const draft = action ? {...values, ...action.values} : values;
    if (!validate(draft)) return;
    if (!workflowServiceRef.current) return;

    // Read again at click time: React may not have rendered a just-changed selection yet.
    if (schema.context) {
      const snapshot = getBindingContextSnapshot();
      const state = useAppBuilderStore.getState();
      const q = state.getQueryState(schema.context.queryName);
      const fresh = workflowFormContext(schema, {data:q?.data || [], loading:!q || !!q.isLoading,
        error:q?.error, truncated:q?.truncated === true, exists:!!state.pageQueries[schema.context.queryName]}, snapshot.params, snapshot.selectionMeta);
      if (!fresh.ready || fresh.key !== context.key) return;
    }
    const latest = getBindingContextSnapshot();
    for (const field of schema.fields) if (field.optionsQuery || field.optionsContextField) {
      const checked = workflowFormOptions(field, latest.queries, context.row);
      const chosen = Array.isArray(values[field.id]) ? values[field.id] : [values[field.id]];
      if (!checked.ready || chosen.some(v=>v !== undefined && v !== null && v !== '' && !checked.options.some(o=>o.value===v))) return;
    }
    const submitKey = context.key;
    const data = {...draft};
    // Bind source fields again; a mutable form draft cannot replace their identity/revision.
    for (const field of schema.fields) if (field.contextField) data[field.id] = context.row?.[field.contextField];
    const signature = JSON.stringify([submitKey, data]);
    if (!command.current || command.current.signature !== signature)
      command.current = {signature, id:crypto.randomUUID()};
    for (const field of schema.fields) if (field.generated === 'commandId') data[field.id] = command.current.id;
    const payloadKey = schema.workflowPayloadVariable || 'form';
    const payload: Record<string, any> = payloadKey === 'form'
      ? { ...data }
      : { [payloadKey]: { ...data } };

    submittingRef.current = true;
    setSubmitting(true);
    try {
      let result;
      if (schema.workflowName) {
        result = await workflowServiceRef.current.executeWorkflow(schema.workflowName, payload, {
          includeUserContext: true,
          user
        });
      } else {
        result = await workflowServiceRef.current.executeWorkflowById(Number(schema.workflowId), payload, {
          includeUserContext: true,
          user
        });
      }

      // A result from a previous selection never populates the current form/page.
      if (activeKey.current !== submitKey) return;
      await applyWorkflowFormResult({
        result, schema, t, drawerTarget, setWorkflowResult,
        markSubmitted: () => { submittedKey.current = submitKey; },
        resetValues: () => setValues(initial),
        clearCommand: () => { command.current = null; },
      });
    } catch (error: any) {
      if (activeKey.current !== submitKey) return;
      setWorkflowResult({
        success: false,
        message: (error?.message && localizeError(error.message))
          || t('widget.formbuilder.unknownError', { defaultValue: 'Unknown error while submitting' }),
        workflow: schema.workflowName || 'Workflow',
        errorLevel: 'error'
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const renderField = (field: FormFieldDefinition) => {
    const value = values[field.id];
    const error = errors[field.id];
    if (field.type === 'hidden' || !fieldShown(field)) return null;
    const common = { id: `fb-${component.id}-${field.id}`, 'aria-invalid': !!error,
      'aria-describedby': error ? `fb-${component.id}-${field.id}-error` : undefined,
      disabled: editMode || submitting || unavailable || field.readOnly || !!field.contextField,
      maxLength: field.maxLength };

    const input = renderFormFieldInput({
      field, value, common, options: optionStates[field.id].options, setValue, t,
    });

    return (
      <fieldset key={field.id} disabled={editMode || submitting || unavailable || field.readOnly || !!field.contextField}
        style={{border:0, padding:0, margin:0, minWidth:0, gridColumn: `span ${Math.min(field.columnSpan ?? 1, schema.columns ?? 1)}` }}>
        <label style={labelStyle} htmlFor={common.id} id={`${common.id}-label`}>
          {shownContextLabel(field) || resolveI18n(field.label, t)}{field.datetimeValue === 'iso-utc' ? ' · ' + (fieldZone(field) || 'UTC') : ''}
          {field.required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
        {input}
        {field.helpText && (
          <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginTop: '2px' }}>{resolveI18n(field.helpText, t)}</div>
        )}
        {error && (
          <div id={`${common.id}-error`} role="alert" style={{ fontSize: '11px', color: 'var(--cs-danger-ink)', marginTop: '2px' }}>{error}</div>
        )}
      </fieldset>
    );
  };

  return (
    <div
      onClick={editMode ? onClick : undefined}
      style={{
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        padding: '14px',
        cursor: editMode ? 'pointer' : 'default'
      }}
    >
      {(schema.title || component.content) && (
        <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>
          {resolveI18n(schema.title || component.content, t)}
        </h3>
      )}
      {schema.description && (
        <p style={{ margin: '0 0 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{resolveI18n(schema.description, t)}</p>
      )}

      {schema.context && unavailable && <p role="status" style={{fontSize:12, color:'var(--apb-muted, #656c7a)'}}>
        {submittedKey.current === context.key
          ? t('widget.formbuilder.refreshRequired', {defaultValue:'Reload the current record before another change.'})
          : t('widget.formbuilder.contextUnavailable', {defaultValue:'Select a current record. The complete context must be available.'})}
      </p>}
      {optionsUnavailable && <p role="status" style={{fontSize:12, color:'var(--apb-muted, #656c7a)'}}>
        {t('widget.formbuilder.optionsUnavailable', {defaultValue:'Available choices must be loaded. Refine the search if necessary.'})}
      </p>}
      {!schemaValid && <p role="alert">{t('widget.formbuilder.schemaInvalid', {defaultValue:'The form configuration is incomplete.'})}</p>}
      {schema.fields.length === 0 ? (
        <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)', padding: '12px 0' }}>
          {t('widget.formbuilder.noFields', { defaultValue: "No fields configured yet - add fields in the properties panel or load the example." })}
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${schema.columns ?? 1}, minmax(0, 1fr))`,
          gap: '12px',
          marginBottom: '14px'
        }}>
          {schema.fields.map(renderField)}
        </div>
      )}

      {submitActions.length === 0 && (
      <button
        type="button"
        onClick={() => handleSubmit()}
        disabled={submitting || unavailable || editMode}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: '6px',
          height: '30px', padding: '0 12px', fontSize: '12px', fontWeight: 500,
          backgroundColor: editMode ? 'var(--apb-placeholder)' : 'var(--cs-accent)',
          color: editMode ? '#ffffff' : 'var(--cs-on-accent, #ffffff)',
          border: 'none',
          borderRadius: 'var(--apb-radius-sm)',
          cursor: editMode ? 'default' : submitting ? 'progress' : 'pointer',
          opacity: submitting ? 0.7 : 1
        }}
      >
        {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
        {resolveI18n(schema.submitLabel, t) || t('props.formbuilder.submit', {defaultValue:'Submit'})}
      </button>
      )}
      {submitActions.length > 0 && (
        <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
          {submitActions.map((action, i) => {
            const main = action.tone ? action.tone === 'primary' : i === 0;
            return (
              <button key={i} type="button" onClick={() => handleSubmit(action)} disabled={submitting || unavailable || editMode}
                data-submit-action={i}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px', height: '30px', padding: '0 12px', fontSize: '12px', fontWeight: 500,
                  backgroundColor: main ? 'var(--apb-primary, #2f5ba8)' : 'var(--apb-surface, #ffffff)', color: main ? 'white' : 'var(--apb-text, #4a5058)',
                  border: main ? 'none' : '1px solid var(--apb-border, #d6d9de)', borderRadius: 'var(--apb-radius-sm)',
                  cursor: submitting ? 'progress' : 'pointer', opacity: submitting ? 0.7 : 1
                }}>
                {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
                {resolveI18n(action.label, t)}
              </button>
            );
          })}
        </div>
      )}
      {cancelText && (
        <button type="button" onClick={editMode ? onClick : () => closeDrawer(drawerTarget)} disabled={submitting}
          style={{ marginLeft: '8px', height: '30px', padding: '0 12px', fontSize: '12px', fontWeight: 500,
            backgroundColor: 'var(--apb-surface, #ffffff)', color: 'var(--apb-text, #4a5058)',
            border: '1px solid var(--apb-border, #d6d9de)', borderRadius: 'var(--apb-radius-sm)', cursor: 'pointer' }}>
          {cancelText}
        </button>
      )}

      {workflowResult && (
        <WorkflowResultDialog result={workflowResult} onClose={() => setWorkflowResult(null)} />
      )}
    </div>
  );
};
