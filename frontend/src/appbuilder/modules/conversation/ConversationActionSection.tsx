import React from 'react';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { PropField, SpecSection, type FieldItem } from '../../components/props';
import { useWorkflowOptions } from '../button/properties/useWorkflowOptions';
import { ENTRY_ACTIONS, entryActionsOf, type ComposerAction } from './composerDraft';
import { DEFAULT_WORKFLOW_INPUT } from './composerWorkflowInput';

/** What Send does: the workflow, its input mapping, the offered actions and who may not see internal entries. */
export function ConversationActionSection(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const { workflows, loading, error } = useWorkflowOptions();
  const props = p.component.properties || {};
  const chosen = workflows.find(w => String(w.id) === String(props.workflowId))?.name || props.workflowName || props.workflowId || '';
  const actionLabels: Record<ComposerAction, string> = {
    reply: t('conversation.reply', { defaultValue: 'Reply' }),
    replyAll: t('conversation.replyAll', { defaultValue: 'Reply all' }),
    forward: t('conversation.forward', { defaultValue: 'Forward' }),
    note: t('conversation.addNote', { defaultValue: 'Add note' }),
    new: t('conversation.newMessage', { defaultValue: 'New message' })
  };

  const items: FieldItem[] = [
    {
      kind: 'custom',
      render: () => (
        <PropField
          label={t('props.conversation.workflow', { defaultValue: 'Workflow started by Send' })}
          hint={error || (loading ? t('props.conversation.workflowsLoading', { defaultValue: 'Loading workflows...' }) : props.workflowName && !props.workflowId ? String(props.workflowName) : undefined)}
        >
          <select
            value={String(props.workflowId || '')}
            onChange={e => p.onUpdateComponent(p.component.id, p.containerId, { properties: { ...props, workflowId: e.target.value, workflowName: '' } })}
          >
            <option value="">{t('props.formbuilder.chooseWorkflow', { defaultValue: 'Choose a workflow...' })}</option>
            {workflows.map(w => (
              <option key={w.id} value={String(w.id)}>
                {w.name}
              </option>
            ))}
          </select>
        </PropField>
      )
    },
    {
      kind: 'custom',
      render: () => (
        <PropField
          label={t('props.conversation.splitWorkflow', { defaultValue: 'Workflow of "Move to new conversation"' })}
          hint={t('props.conversation.splitWorkflowHint', { defaultValue: 'Optional. Gets conversation, entryIds and subject; use the node "Split conversation" in it.' })}
        >
          <select
            value={String(props.splitWorkflowId || '')}
            onChange={e => p.onUpdateComponent(p.component.id, p.containerId, { properties: { ...props, splitWorkflowId: e.target.value } })}
          >
            <option value="">{t('props.conversation.noSplit', { defaultValue: 'Not offered' })}</option>
            {workflows.map(w => (
              <option key={w.id} value={String(w.id)}>
                {w.name}
              </option>
            ))}
          </select>
        </PropField>
      )
    },
    {
      kind: 'code',
      key: 'workflowInput',
      rows: 9,
      fallback: DEFAULT_WORKFLOW_INPUT,
      label: t('props.conversation.workflowInput', { defaultValue: 'Workflow input (JSON object)' }),
      hint: t('props.conversation.workflowInputHint', {
        defaultValue:
          'Values may use ${composer.text}, ${composer.visibility}, ${composer.recipients}, ${composer.subject}, ${composer.action}, ${entry.id} or ${entry.<column>}, ${param.x} and ${filter.x}. A value that is only a placeholder keeps its type.'
      })
    },
    {
      kind: 'custom',
      render: (_props, set) => {
        const on = entryActionsOf(props.entryActions);
        return (
          <PropField label={t('props.conversation.entryActions', { defaultValue: 'Actions on each entry' })}>
            <div className="apb-prop-checks">
              {ENTRY_ACTIONS.map(action => (
                <label key={action} style={{ display: 'inline-flex', gap: 4, marginRight: 10 }}>
                  <input
                    type="checkbox"
                    checked={on.includes(action)}
                    onChange={e => set('entryActions', ENTRY_ACTIONS.filter(a => (a === action ? e.target.checked : on.includes(a))).join(','))}
                  />
                  {actionLabels[action]}
                </label>
              ))}
            </div>
          </PropField>
        );
      }
    },
    { kind: 'toggle', key: 'newMessage', defaultOn: true, boolean: true, label: t('props.conversation.newMessage', { defaultValue: 'New message button at the top' }) },
    {
      kind: 'toggle',
      key: 'refreshQueries',
      defaultOn: true,
      boolean: true,
      label: t('props.conversation.refreshQueries', { defaultValue: 'Reload all page queries after a send' })
    },
    { kind: 'number', key: 'maxLength', placeholder: '20000', label: t('props.conversation.maxLength', { defaultValue: 'Maximum message length' }) },
    {
      key: 'hideInternalForRoles',
      placeholder: 'CUSTOMER, GUEST',
      label: t('props.conversation.hideInternalForRoles', { defaultValue: 'Hide internal entries for roles' }),
      hint: t('props.conversation.hideInternalHint', {
        defaultValue: 'Comma list. The page query is the security boundary: it must leave out internal rows for these roles itself, e.g. with ${user.roles}.'
      })
    }
  ];

  return (
    <SpecSection
      id="conversation.actions"
      icon={<Workflow />}
      title={t('props.conversation.sectionActions', { defaultValue: 'Actions and workflow' })}
      items={items}
      {...p}
      summary={chosen ? String(chosen) : t('props.panel.none', { defaultValue: 'None' })}
    />
  );
}
