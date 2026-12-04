import React from 'react';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BindingInput } from '../../../../components/common/BindingInput';
import { PropField, PropRow, PropSection, ToggleField } from '../../../../components/props';
import type { ButtonConfigApi } from '../useButtonConfig';
import type { WorkflowOption } from '../useWorkflowOptions';
import { WorkflowSelect } from './WorkflowSelect';

/** The main workflow the click starts, its input and confirmation. */
export const WorkflowSection: React.FC<{
  api: ButtonConfigApi;
  workflows: WorkflowOption[];
  loading: boolean;
  error: string | null;
}> = ({ api, workflows, loading, error }) => {
  const { t } = useTranslation();
  const action = api.config.mainAction || {};
  const set = api.setMainAction;

  return (
    <PropSection
      id="button.workflow"
      icon={<Workflow />}
      title={t('props.button.sectionWorkflow', { defaultValue: 'Workflow' })}
      summary={action.workflowName || t('props.panel.none', { defaultValue: 'None' })}
    >
      <WorkflowSelect
        value={action.workflowId}
        currentName={action.workflowName}
        currentLabel={action.workflowName}
        workflows={workflows}
        loading={loading}
        error={error}
        onChange={set}
      />
      <PropField label={t('props.button.workflowNameManual', { defaultValue: 'Workflow name (manual)' })}>
        <input
          type="text"
          value={action.workflowName || ''}
          placeholder={t('props.button.workflowNamePlaceholder', { defaultValue: 'Workflow name' })}
          onChange={event => set({ workflowName: event.target.value, workflowLabel: event.target.value })}
        />
      </PropField>
      <PropRow cols={2}>
        <PropField label={t('props.button.inputVariable', { defaultValue: 'Input variable' })}>
          <input
            type="text"
            value={action.inputVariableName || ''}
            placeholder={t('props.button.inputVariablePlaceholder', { defaultValue: 'e.g. selectedRow' })}
            onChange={event => set({ inputVariableName: event.target.value })}
          />
        </PropField>
        <PropField label={t('props.button.dataSource', { defaultValue: 'Data source (global variable)' })}>
          <input
            type="text"
            value={action.dataVariable || ''}
            placeholder={t('props.button.dataSourcePlaceholder', { defaultValue: 'e.g. capiscoSelectedRow' })}
            onChange={event => set({ dataVariable: event.target.value })}
          />
        </PropField>
      </PropRow>
      <ToggleField
        label={t('props.button.requiresSelection', { defaultValue: 'Selection required' })}
        checked={Boolean(action.requiresSelection)}
        onChange={requiresSelection => set({ requiresSelection })}
      />
      <ToggleField
        label={t('props.button.allowMultiSelect', { defaultValue: 'Allow multiple selection' })}
        checked={Boolean(action.allowMultiSelect)}
        onChange={allowMultiSelect => set({ allowMultiSelect })}
      />
      <ToggleField
        label={t('props.button.confirmBeforeRun', { defaultValue: 'Confirmation before running' })}
        checked={Boolean(action.confirmationRequired)}
        onChange={confirmationRequired => set({ confirmationRequired })}
      />
      {action.confirmationRequired && (
        <PropField label={t('props.button.confirmMessage', { defaultValue: 'Confirmation message' })}>
          <BindingInput
            value={action.confirmationMessage || ''}
            onChange={confirmationMessage => set({ confirmationMessage })}
            placeholder={t('props.button.confirmPlaceholder', { defaultValue: 'Please confirm the action' })}
          />
        </PropField>
      )}
      <PropField label={t('props.button.successText', { defaultValue: 'Success message' })}>
        <input type="text" value={action.successText || ''} onChange={event => set({ successText: event.target.value })} />
      </PropField>
      <PropField label={t('props.button.resultVariable', { defaultValue: 'Save workflow result in variable (optional)' })}>
        <input type="text" value={action.resultVariable || ''} onChange={event => set({ resultVariable: event.target.value })} />
      </PropField>
      <PropField label={t('props.button.additionalPayload', { defaultValue: 'Additional payload (JSON)' })}>
        <textarea
          rows={3}
          className="apb-prop-code"
          value={action.additionalPayload || ''}
          placeholder='{"key": "value"}'
          onChange={event => set({ additionalPayload: event.target.value })}
        />
      </PropField>
    </PropSection>
  );
};
