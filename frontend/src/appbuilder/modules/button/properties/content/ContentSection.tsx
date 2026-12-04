import React from 'react';
import { Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection, PropTitleSlot } from '../../../../components/props';
import type { ButtonConfigApi } from '../useButtonConfig';

/** What the button says and when it can be pressed. */
export const ContentSection: React.FC<{ api: ButtonConfigApi; label: string }> = ({ api, label }) => {
  const { t } = useTranslation();
  const { raw, setRaw } = api;
  return (
    <PropSection
      id="button.content"
      defaultOpen
      icon={<Type />}
      title={t('props.panel.content', { defaultValue: 'Content' })}
      summary={[label, raw.enabledWhen ? t('props.button.summaryConditional', { defaultValue: 'conditional' }) : ''].filter(Boolean).join(' · ')}
    >
      <PropTitleSlot />
      <PropField
        label={t('props.button.enabledWhenLabel', { defaultValue: 'Enabled only when' })}
        hint={t('props.button.enabledWhenHint', {
          defaultValue: 'Binding, e.g. {{example}}; empty = always enabled.',
          example: '{{params.operationCheck}}',
          interpolation: { escapeValue: false }
        })}
      >
        <input
          type="text"
          value={String(raw.enabledWhen || '')}
          placeholder="{{params.operationCheck}}"
          onChange={event => setRaw('enabledWhen', event.target.value || undefined)}
        />
      </PropField>
    </PropSection>
  );
};
