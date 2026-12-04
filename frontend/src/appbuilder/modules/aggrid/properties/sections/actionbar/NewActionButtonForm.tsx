import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { ColorField, IconField, PropField, PropGroup, PropRow, ToggleField } from '../../../../../components/props';
import type { ActionButtonConfig } from '../../../shared/types';
import { ActionAvailability } from './ActionAvailability';

const EMPTY: Partial<ActionButtonConfig> = {
  label: '',
  workflow: '',
  requiresSelection: true,
  multiSelectAllowed: false,
  bgColor: 'transparent',
  textColor: '#ffffff',
  confirmationRequired: false
};

/** Builds the stored button exactly as before (id action-<time>, defaults for the colours). */
export function buildActionButton(draft: Partial<ActionButtonConfig>, now = Date.now()): ActionButtonConfig {
  return {
    id: `action-${now}`,
    label: draft.label || '',
    workflow: draft.workflow || '',
    disabled: draft.disabled === true,
    disabledReason: draft.disabledReason || undefined,
    requiresSelection: draft.requiresSelection !== false,
    multiSelectAllowed: draft.multiSelectAllowed === true,
    bgColor: draft.bgColor || 'transparent',
    textColor: draft.textColor || '#ffffff',
    icon: draft.icon,
    iconColor: draft.iconColor,
    confirmationRequired: draft.confirmationRequired === true,
    confirmationMessage: draft.confirmationMessage
  } as ActionButtonConfig;
}

/** "Add action button": label and workflow (or a disabled placeholder), icon, style, selection rules. */
export const NewActionButtonForm: React.FC<{ onAdd: (button: ActionButtonConfig) => void }> = ({ onAdd }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Partial<ActionButtonConfig>>(EMPTY);
  const set = (updates: Partial<ActionButtonConfig>) => setDraft(previous => ({ ...previous, ...updates }));
  const transparent = !draft.bgColor || draft.bgColor === 'transparent';
  const canAdd = !!draft.label?.trim() && (!!draft.workflow?.trim() || draft.disabled === true);

  return (
    <PropGroup title={t('editor.addActionButton', { defaultValue: 'Add action button' })}>
      <PropRow cols={2}>
        <PropField label={t('editor.buttonLabel', { defaultValue: 'Label' })}>
          <input
            type="text"
            value={draft.label || ''}
            placeholder={t('props.actionbar.labelPlaceholder', { defaultValue: 'e.g. Approve, Reject, ...' })}
            onChange={e => set({ label: e.target.value })}
          />
        </PropField>
        <PropField label={t('editor.workflow', { defaultValue: 'Workflow' })}>
          <input
            type="text"
            value={draft.workflow || ''}
            placeholder={t('props.actionbar.workflowPlaceholder', { defaultValue: 'e.g. wf1, wf2, ...' })}
            onChange={e => set({ workflow: e.target.value })}
          />
        </PropField>
      </PropRow>
      <ActionAvailability action={draft} onChange={set} />
      <IconField
        label={t('props.actionbar.iconOptional', { defaultValue: 'Icon (optional)' })}
        value={draft.icon || ''}
        onChange={name => set({ icon: name || undefined })}
      />
      <PropRow cols={2}>
        <ColorField
          label={t('props.common.iconColor', { defaultValue: 'Icon colour' })}
          value={draft.iconColor || ''}
          fallback="#4a5058"
          onChange={colour => set({ iconColor: colour })}
        />
      </PropRow>

      {/*
        Transparent is the normal case: ten coloured surfaces side by side all
        shout equally loudly, and then the colour carries no meaning any more.
        The icon keeps its colour - that is what tells the actions apart.
      */}
      <ToggleField
        label={t('props.actionbar.styleTransparent', { defaultValue: 'Transparent (border only, the symbol keeps its colour)' })}
        checked={transparent}
        onChange={checked => set({ bgColor: checked ? 'transparent' : '#2f5ba8', textColor: checked ? '' : draft.textColor || '#ffffff' })}
      />
      {!transparent && (
        <PropRow cols={2}>
          <ColorField
            label={t('props.common.background', { defaultValue: 'Background' })}
            value={draft.bgColor || ''}
            fallback="#2f5ba8"
            onChange={colour => set({ bgColor: colour })}
          />
          <ColorField
            label={t('props.common.textColor', { defaultValue: 'Text colour' })}
            value={draft.textColor || ''}
            fallback="#ffffff"
            onChange={colour => set({ textColor: colour })}
          />
        </PropRow>
      )}
      <div className="apb-grid-preview" aria-hidden="true">
        <span
          style={
            transparent
              ? { border: '1px solid var(--apb-border-field)', color: 'var(--apb-text)' }
              : { background: draft.bgColor, color: draft.textColor || '#ffffff' }
          }
        >
          {draft.label || t('props.actionbar.buttonPreview', { defaultValue: 'Button preview' })}
        </span>
      </div>

      <ToggleField
        label={t('props.button.requiresSelection', { defaultValue: 'Selection required' })}
        checked={draft.requiresSelection !== false}
        onChange={checked => set({ requiresSelection: checked })}
      />
      <ToggleField
        label={t('editor.multiSelectAllowed', { defaultValue: 'Multi-select allowed' })}
        checked={draft.multiSelectAllowed === true}
        onChange={checked => set({ multiSelectAllowed: checked })}
      />
      <ToggleField
        label={t('props.button.confirmRequired', { defaultValue: 'Confirmation required' })}
        checked={draft.confirmationRequired === true}
        onChange={checked => set({ confirmationRequired: checked })}
      />
      {draft.confirmationRequired && (
        <PropField label={t('props.button.confirmMessage', { defaultValue: 'Confirmation message' })}>
          <input
            type="text"
            value={draft.confirmationMessage || ''}
            placeholder={t('props.actionbar.confirmPlaceholder', { defaultValue: 'Do you really want to run this action?' })}
            onChange={e => set({ confirmationMessage: e.target.value })}
          />
        </PropField>
      )}
      <div>
        <button
          type="button"
          className="apb-grid-btn apb-prop-button apb-prop-button--primary"
          disabled={!canAdd}
          onClick={() => {
            if (!canAdd) return;
            onAdd(buildActionButton(draft));
            setDraft(EMPTY);
          }}
        >
          <Plus size={14} aria-hidden="true" /> {t('props.actionbar.addButton', { defaultValue: 'Add a button' })}
        </button>
      </div>
    </PropGroup>
  );
};
