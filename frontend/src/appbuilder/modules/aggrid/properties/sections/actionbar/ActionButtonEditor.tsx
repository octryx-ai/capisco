import React from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, IconField, PropField, PropGroup, PropRow, ToggleField } from '../../../../../components/props';
import { KeyValueEditor } from '../../../../../components/props/keyvalue/KeyValueEditor';
import type { ActionButtonConfig } from '../../../shared/types';
import { ActionAvailability } from './ActionAvailability';
import type { DialogOption } from './useDialogs';

/**
 * The settings of one saved action button, shown inline under its row.
 * Every change is written at once (as before); the keys and value types are
 * the same as the former table editor.
 */
export const ActionButtonEditor: React.FC<{
  button: ActionButtonConfig;
  dialogs: DialogOption[];
  onChange: (updates: Partial<ActionButtonConfig>) => void;
}> = ({ button, dialogs, onChange }) => {
  const { t } = useTranslation();
  const type = button.actionType || 'workflow';
  const retired = t('props.actionbar.retired', { defaultValue: 'retired' });
  return (
    <>
      <PropField label={t('editor.buttonLabel', { defaultValue: 'Label' })}>
        <input type="text" value={button.label} onChange={e => onChange({ label: e.target.value })} />
      </PropField>
      <IconField
        label={t('componentProps.menu.icon', { defaultValue: 'Icon' })}
        value={button.icon || ''}
        onChange={name => onChange({ icon: name || undefined })}
      />
      <PropRow cols={2}>
        <ColorField
          label={t('props.common.iconColor', { defaultValue: 'Icon colour' })}
          value={button.iconColor || ''}
          fallback="#4a5058"
          onChange={colour => onChange({ iconColor: colour })}
        />
      </PropRow>
      <ActionAvailability action={button} onChange={onChange} />

      <PropGroup title={t('props.aggrid.whatRuns', { defaultValue: 'What the button runs' })}>
        {/* A button starts a workflow; http, write and kv stay selectable only on buttons that already use them. */}
        <PropField
          label={t('props.aggrid.actionType', { defaultValue: 'Action type' })}
          hint={
            type === 'workflow'
              ? undefined
              : t('props.actionbar.retiredHint', {
                  defaultValue:
                    'Buttons start a workflow. Move this call into a workflow (HTTP request, data write or key/value node) and choose Workflow here; until then it keeps running, after approval with ${param.x} and ${filter.x}.'
                })
          }
        >
          <select value={type} onChange={e => onChange({ actionType: e.target.value as ActionButtonConfig['actionType'] })}>
            <option value="workflow">{t('editor.workflow', { defaultValue: 'Workflow' })}</option>
            {type === 'http' && <option value="http">{t('props.actionbar.typeHttp', { defaultValue: 'HTTP service' })} ({retired})</option>}
            {type === 'write' && <option value="write">{t('props.actionbar.typeDatasetWrite', { defaultValue: 'Dataset write (server side, only with approval)' })} ({retired})</option>}
            {type === 'kv' && <option value="kv">{t('props.actionbar.typeKvWrite', { defaultValue: 'Key/value write Redis/DynamoDB (server side, only with approval)' })} ({retired})</option>}
          </select>
        </PropField>
        <PropField label={t('editor.workflow', { defaultValue: 'Workflow' })}>
          <input
            type="text"
            value={button.workflow}
            placeholder={t('props.button.workflowNamePlaceholder', { defaultValue: 'Workflow name' })}
            onChange={e => onChange({ workflow: e.target.value })}
          />
        </PropField>

        {type === 'workflow' && (
          <>
            <KeyValueEditor
              label={t('props.actionbar.fixedValues', { defaultValue: 'Fixed values for this button' })}
              keyLabel={t('props.panel.colName', { defaultValue: 'Name' })}
              keyPlaceholder="action"
              valueLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
              valuePlaceholder="urgent"
              value={button.workflowInput || ''}
              onChange={json => onChange({ workflowInput: json })}
            />
            <PropField label={t('props.aggrid.workflowFields', { defaultValue: 'Fields to send' })}>
              <textarea
                className="apb-prop-code"
                rows={2}
                value={button.workflowFields || ''}
                placeholder={t('editor.workflowFields.placeholder', { defaultValue: 'Fields to send, comma separated - empty sends the whole row' })}
                onChange={e => onChange({ workflowFields: e.target.value })}
              />
            </PropField>
          </>
        )}

        {type === 'kv' && (
          <>
            <PropField label={t('props.aggrid.kvDatasource', { defaultValue: 'Data source ID' })}>
              <input
                type="number"
                value={button.kvDatasourceId ?? ''}
                placeholder={t('props.actionbar.datasourceId', { defaultValue: 'Data source ID (REDIS or DYNAMODB)' })}
                onChange={e => onChange({ kvDatasourceId: e.target.value ? Number(e.target.value) : undefined })}
              />
            </PropField>
            <PropField label={t('props.aggrid.kvRequestLabel', { defaultValue: 'Request (JSON)' })}>
              <textarea
                className="apb-prop-code"
                rows={3}
                value={button.kvBodyTemplate || ''}
                placeholder={t('props.actionbar.kvRequest', {
                  defaultValue: 'Request (JSON) with placeholders, e.g. {"operation":"SET","key":"status:order:${order_id}","value":"01","ttlSeconds":86400}'
                })}
                onChange={e => onChange({ kvBodyTemplate: e.target.value })}
              />
            </PropField>
          </>
        )}

        {type === 'write' && (
          <>
            <PropRow cols={3}>
              <PropField label={t('props.common.datasetId', { defaultValue: 'Dataset ID' })}>
                <input
                  type="number"
                  value={button.writeDatasetId ?? ''}
                  onChange={e => onChange({ writeDatasetId: e.target.value ? Number(e.target.value) : undefined })}
                />
              </PropField>
              <PropField label={t('props.actionbar.table', { defaultValue: 'Table' })}>
                <input type="text" value={button.writeTable || ''} onChange={e => onChange({ writeTable: e.target.value })} />
              </PropField>
              <PropField label={t('props.aggrid.operation', { defaultValue: 'Operation' })}>
                <select value={button.writeOperation || 'UPDATE'} onChange={e => onChange({ writeOperation: e.target.value as any })}>
                  <option>INSERT</option>
                  <option>UPDATE</option>
                  <option>DELETE</option>
                </select>
              </PropField>
            </PropRow>
            <KeyValueEditor
              label={t('props.actionbar.writeValuesList', { defaultValue: 'Values to write' })}
              hint={t('props.actionbar.templateValuesHint', { defaultValue: 'Values may use ${field} and ${input.x} placeholders.' })}
              keyLabel={t('props.actionbar.colColumn', { defaultValue: 'Column' })}
              keyPlaceholder="status"
              valueLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
              valuePlaceholder="${input.reason}"
              value={button.writeValuesTemplate || ''}
              onChange={json => onChange({ writeValuesTemplate: json })}
            />
            <KeyValueEditor
              label={t('props.actionbar.writeWhereList', { defaultValue: 'Rows to change (WHERE column = value)' })}
              keyLabel={t('props.actionbar.colColumn', { defaultValue: 'Column' })}
              keyPlaceholder="order_id"
              valueLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
              valuePlaceholder="${order_id}"
              value={button.writeWhereTemplate || ''}
              onChange={json => onChange({ writeWhereTemplate: json })}
            />
          </>
        )}

        {type === 'http' && (
          <>
            <PropRow cols={2}>
              <PropField label={t('props.aggrid.httpMethod', { defaultValue: 'Method' })}>
                <select value={button.httpMethod || 'POST'} onChange={e => onChange({ httpMethod: e.target.value as any })}>
                  <option>GET</option>
                  <option>POST</option>
                  <option>PUT</option>
                  <option>DELETE</option>
                </select>
              </PropField>
              <PropField label={t('props.aggrid.httpUrlLabel', { defaultValue: 'URL' })}>
                <input
                  type="text"
                  value={button.httpUrl || ''}
                  placeholder={t('props.actionbar.httpUrl', { defaultValue: 'URL, e.g. /api/service?order=${order_id}' })}
                  onChange={e => onChange({ httpUrl: e.target.value })}
                />
              </PropField>
            </PropRow>
            <PropField label={t('props.aggrid.bodyLabel', { defaultValue: 'Body template' })}>
              <textarea
                className="apb-prop-code"
                rows={3}
                value={button.httpBodyTemplate || ''}
                placeholder={t('props.actionbar.bodyTemplate', { defaultValue: 'Body template (JSON) with ${field} placeholders' })}
                onChange={e => onChange({ httpBodyTemplate: e.target.value })}
              />
            </PropField>
            <ToggleField
              label={t('props.actionbar.showResponseDialog', { defaultValue: 'Show the result view' })}
              checked={button.showResponseDialog !== false}
              onChange={checked => onChange({ showResponseDialog: checked })}
            />
          </>
        )}
      </PropGroup>

      <PropGroup title={t('props.aggrid.whoAndWhen', { defaultValue: 'Who, when and forms' })}>
        <ToggleField
          label={t('props.button.requiresSelection', { defaultValue: 'Selection required' })}
          checked={button.requiresSelection !== false}
          onChange={checked => onChange({ requiresSelection: checked })}
        />
        <ToggleField
          label={t('editor.multiSelectAllowed', { defaultValue: 'Multi-select allowed' })}
          checked={button.multiSelectAllowed === true}
          onChange={checked => onChange({ multiSelectAllowed: checked })}
        />
        <ToggleField
          label={t('props.button.confirmRequired', { defaultValue: 'Confirmation required' })}
          checked={button.confirmationRequired === true}
          onChange={checked => onChange({ confirmationRequired: checked })}
        />
        {button.confirmationRequired && (
          <PropField label={t('props.button.confirmMessage', { defaultValue: 'Confirmation message' })}>
            <input
              type="text"
              value={button.confirmationMessage || ''}
              placeholder={t('props.actionbar.confirmPlaceholder', { defaultValue: 'Do you really want to run this action?' })}
              onChange={e => onChange({ confirmationMessage: e.target.value })}
            />
          </PropField>
        )}
        <PropField label={t('props.aggrid.visibleRoles', { defaultValue: 'Visible for roles' })}>
          <input
            type="text"
            value={button.visibleRoles || ''}
            placeholder={t('props.actionbar.visibleForRoles', { defaultValue: 'Visible for roles (comma list, empty = everyone)' })}
            onChange={e => onChange({ visibleRoles: e.target.value })}
          />
        </PropField>
        <ToggleField
          label={t('props.actionbar.fourEyes', { defaultValue: 'Four-eyes approval required (a second user confirms, the backend runs it)' })}
          checked={button.requiresApproval === true}
          onChange={checked => onChange({ requiresApproval: checked })}
        />
        {button.requiresApproval && (
          <PropField label={t('props.aggrid.approverRoleLabel', { defaultValue: 'Approver role' })}>
            <input
              type="text"
              value={button.approverRole || ''}
              placeholder={t('props.actionbar.approverRole', { defaultValue: 'Approver role (empty = any second user, ADMIN always)' })}
              onChange={e => onChange({ approverRole: e.target.value })}
            />
          </PropField>
        )}
        <PropRow cols={2}>
          <PropField label={t('props.aggrid.requestDialog', { defaultValue: 'Input form before running' })}>
            <select value={button.requestDialogId ?? ''} onChange={e => onChange({ requestDialogId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{t('editor.dialog.none', { defaultValue: 'Ask before running: no form' })}</option>
              {dialogs
                .filter(d => d.purpose !== 'RESPONSE')
                .map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </PropField>
          <PropField label={t('props.aggrid.responseDialog', { defaultValue: 'Result view' })}>
            <select value={button.responseDialogId ?? ''} onChange={e => onChange({ responseDialogId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{t('editor.dialog.noneResult', { defaultValue: 'Show result: default message' })}</option>
              {dialogs
                .filter(d => d.purpose === 'RESPONSE')
                .map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </PropField>
        </PropRow>
        {/* The old field list on the button stays visible as long as it is filled - otherwise it would vanish unnoticed. */}
        {button.requestFields && !button.requestDialogId && (
          <PropField label={t('props.aggrid.requestFieldsLegacy', { defaultValue: 'Input fields (legacy JSON)' })}>
            <textarea className="apb-prop-code" rows={3} value={button.requestFields} onChange={e => onChange({ requestFields: e.target.value })} />
          </PropField>
        )}
      </PropGroup>
    </>
  );
};
