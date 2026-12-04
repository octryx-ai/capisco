import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, ToggleField } from '../../../../../components/props';
import type { ActionButtonConfig } from '../../../shared/types';

/** An action can be registered disabled, with the reason the user sees. */
export function ActionAvailability({ action, onChange }: { action: Partial<ActionButtonConfig>; onChange: (updates: Partial<ActionButtonConfig>) => void }) {
  const { t } = useTranslation();
  return <>
    <ToggleField label={t('props.actionbar.disabled', { defaultValue: 'Keep action disabled' })} checked={action.disabled === true}
      onChange={checked => onChange({ disabled: checked })} />
    {action.disabled && (
      <PropField label={t('props.actionbar.disabledReason', { defaultValue: 'Reason shown to the user' })}>
        <input value={action.disabledReason || ''} onChange={event => onChange({ disabledReason: event.target.value })} />
      </PropField>
    )}
  </>;
}
