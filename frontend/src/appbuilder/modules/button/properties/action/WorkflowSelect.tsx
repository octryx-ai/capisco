import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../../../../components/props';
import type { WorkflowTriggerConfig } from '../../types';
import type { WorkflowOption } from '../useWorkflowOptions';

/** Picks a workflow; writes id, name and label together, as before. */
export const WorkflowSelect: React.FC<{
  value?: string;
  currentName?: string;
  currentLabel?: string;
  workflows: WorkflowOption[];
  loading?: boolean;
  error?: string | null;
  onChange: (changes: Partial<WorkflowTriggerConfig>) => void;
}> = ({ value, currentName, currentLabel, workflows, loading, error, onChange }) => {
  const { t } = useTranslation();
  return (
    <PropField label={t('props.button.chooseWorkflow', { defaultValue: 'Choose a workflow' })}>
      <select value={value || ''} onChange={event => {
        const workflowId = event.target.value;
        if (!workflowId) {
          onChange({ workflowId: undefined, workflowName: undefined, workflowLabel: undefined });
          return;
        }
        const workflow = workflows.find(item => String(item.id) === workflowId);
        onChange({ workflowId, workflowName: workflow?.name || currentName, workflowLabel: workflow?.name || currentLabel });
      }}>
        <option value="">{t('props.common.noSelection', { defaultValue: 'No selection' })}</option>
        {loading && <option value="" disabled>{t('props.button.loadingWorkflows', { defaultValue: 'Loading workflows...' })}</option>}
        {!loading && error && <option value="" disabled>{error}</option>}
        {workflows.map(workflow => <option key={workflow.id} value={workflow.id}>{workflow.name}</option>)}
      </select>
    </PropField>
  );
};
