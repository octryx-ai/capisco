import React, { useEffect, useState } from 'react';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import WorkflowService from '../../../../services/WorkflowService';
import { useAuth } from '../../../../context/AuthContext';
import { PropField, PropSection } from '../../../components/props';
import type { FormSchema } from '../types';

/** The workflow a submit runs (chosen by stable id; a legacy name-only setting stays visible) and the payload key. */
export const WorkflowSection: React.FC<{ componentId: string; schema: FormSchema; updateSchema: (updates: Partial<FormSchema>) => void }> = ({
  componentId,
  schema,
  updateSchema
}) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await new WorkflowService(getBackendUrl, getApiHeaders).getAllWorkflows();
        if (!cancelled) setWorkflows(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    if (typeof getBackendUrl === 'function') load();
    return () => {
      cancelled = true;
    };
  }, [getBackendUrl, getApiHeaders]);

  const byName = workflows.find(wf => wf.name === schema.workflowName);
  const value = schema.workflowId || byName?.id?.toString() || schema.workflowName || '';
  const chosen = workflows.find(wf => String(wf.id) === String(schema.workflowId))?.name || schema.workflowName || schema.workflowId;

  return (
    <PropSection
      id="formbuilder.workflow"
      defaultOpen
      icon={<Workflow />}
      title={t('props.formbuilder.sectionWorkflow', { defaultValue: 'On submit' })}
      summary={chosen ? String(chosen) : t('props.panel.none', { defaultValue: 'None' })}
    >
      <PropField id={`form-workflow-${componentId}`} label={t('props.formbuilder.workflow', { defaultValue: 'Workflow (run on submit)' })}>
        {failed ? (
          <input
            type="text"
            placeholder={t('props.button.workflowNamePlaceholder', { defaultValue: 'Workflow name' })}
            value={schema.workflowName || ''}
            onChange={event => updateSchema({ workflowName: event.target.value })}
          />
        ) : (
          <select value={value} onChange={event => updateSchema({ workflowId: event.target.value || undefined, workflowName: undefined })}>
            <option value="">{t('props.formbuilder.chooseWorkflow', { defaultValue: 'Choose a workflow...' })}</option>
            {schema.workflowName && !workflows.some(wf => wf.name === schema.workflowName) && (
              <option value={schema.workflowName}>{schema.workflowName}</option>
            )}
            {workflows.map(wf => (
              <option key={wf.id} value={String(wf.id)}>
                {wf.name}
              </option>
            ))}
          </select>
        )}
      </PropField>
      <PropField label={t('props.formbuilder.payloadVariable', { defaultValue: 'Payload variable (key in the workflow input; empty = the fields directly)' })}>
        <input
          type="text"
          placeholder={t('props.formbuilder.payloadPlaceholder', { defaultValue: 'e.g. payload' })}
          value={schema.workflowPayloadVariable || ''}
          onChange={event => updateSchema({ workflowPayloadVariable: event.target.value || undefined })}
        />
      </PropField>
    </PropSection>
  );
};
