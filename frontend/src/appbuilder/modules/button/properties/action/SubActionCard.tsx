import React from 'react';
import { useTranslation } from 'react-i18next';
import { BindingInput } from '../../../../components/common/BindingInput';
import { IconField, PropField, PropRow, ToggleField } from '../../../../components/props';
import type { ButtonSubAction } from '../../types';
import type { WorkflowOption } from '../useWorkflowOptions';
import { WorkflowSelect } from './WorkflowSelect';

/** One entry of the dropdown: its text, workflow, input and icon. */
export const SubActionCard: React.FC<{
  action: ButtonSubAction;
  workflows: WorkflowOption[];
  onChange: (changes: Partial<ButtonSubAction>) => void;
  onRemove: () => void;
}> = ({ action, workflows, onChange, onRemove }) => {
  const { t } = useTranslation();
  return (
    <div className="apb-prop-subcard" data-prop-field>
      <PropField
        label={t('props.button.textPlaceholder', { defaultValue: 'Button text' })}
        aside={
          <button type="button" className="apb-prop-link apb-prop-link--danger" onClick={onRemove}>
            {t('props.common.remove', { defaultValue: 'Remove' })}
          </button>
        }
      >
        <BindingInput
          value={action.label || ''}
          onChange={label => onChange({ label })}
          placeholder={t('props.button.actionTitle', { defaultValue: 'Action title' })}
        />
      </PropField>
      <WorkflowSelect
        value={action.workflowId}
        currentName={action.workflowName}
        currentLabel={action.workflowLabel}
        workflows={workflows}
        onChange={onChange}
      />
      <PropField label={t('props.button.workflowNameManual', { defaultValue: 'Workflow name (manual)' })}>
        <input
          type="text"
          value={action.workflowName || ''}
          placeholder={t('props.button.workflowNamePlaceholder', { defaultValue: 'Workflow name' })}
          onChange={event => onChange({ workflowName: event.target.value, workflowLabel: event.target.value })}
        />
      </PropField>
      <PropRow cols={2}>
        <PropField label={t('props.button.inputVariable', { defaultValue: 'Input variable' })}>
          <input
            type="text"
            value={action.inputVariableName || ''}
            placeholder="selectedRows"
            onChange={event => onChange({ inputVariableName: event.target.value })}
          />
        </PropField>
        <PropField label={t('props.button.dataVariable', { defaultValue: 'Data variable' })}>
          <input
            type="text"
            value={action.dataVariable || ''}
            placeholder="capiscoSelectedRows"
            onChange={event => onChange({ dataVariable: event.target.value })}
          />
        </PropField>
      </PropRow>
      <ToggleField
        label={t('props.button.requiresSelection', { defaultValue: 'Selection required' })}
        checked={Boolean(action.requiresSelection)}
        onChange={requiresSelection => onChange({ requiresSelection })}
      />
      <ToggleField
        label={t('props.common.multiple', { defaultValue: 'Multiple selection' })}
        checked={Boolean(action.allowMultiSelect)}
        onChange={allowMultiSelect => onChange({ allowMultiSelect })}
      />
      <ToggleField
        label={t('props.button.confirmRequired', { defaultValue: 'Confirmation required' })}
        checked={Boolean(action.confirmationRequired)}
        onChange={confirmationRequired => onChange({ confirmationRequired })}
      />
      {action.confirmationRequired && (
        <PropField label={t('props.button.confirmMessage', { defaultValue: 'Confirmation message' })}>
          <input
            type="text"
            value={action.confirmationMessage || ''}
            placeholder={t('props.button.confirmText', { defaultValue: 'Confirmation text' })}
            onChange={event => onChange({ confirmationMessage: event.target.value })}
          />
        </PropField>
      )}
      <PropField label={t('props.button.additionalPayload', { defaultValue: 'Additional payload (JSON)' })}>
        <textarea
          rows={3}
          className="apb-prop-code"
          value={action.additionalPayload || ''}
          placeholder='{"key": "value"}'
          onChange={event => onChange({ additionalPayload: event.target.value })}
        />
      </PropField>
      <IconField label={t('props.common.icon', { defaultValue: 'Icon' })} value={action.icon || ''} onChange={icon => onChange({ icon })} />
    </div>
  );
};
