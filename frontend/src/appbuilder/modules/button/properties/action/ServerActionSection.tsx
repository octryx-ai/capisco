import React from 'react';
import { Server } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, ToggleField } from '../../../../components/props';
import { isOn, jsonText } from '../options';
import type { ButtonConfigApi } from '../useButtonConfig';

/** A registered server action (e.g. jobs.start) and what happens with its result. */
export const ServerActionSection: React.FC<{ api: ButtonConfigApi }> = ({ api }) => {
  const { t } = useTranslation();
  const { raw, setRaw } = api;
  const text = (key: string, label: string, placeholder = '') => (
    <PropField key={key} label={label}>
      <input type="text" value={String(raw[key] || '')} placeholder={placeholder} onChange={event => setRaw(key, event.target.value)} />
    </PropField>
  );

  return (
    <PropSection id="button.serverAction" icon={<Server />} title={t('props.button.sectionServerAction', { defaultValue: 'Server action' })}
      summary={raw.serverAction || t('props.panel.none', { defaultValue: 'None' })}>
      {text('serverAction', t('props.button.serverAction', { defaultValue: 'Action (e.g. jobs.start)' }), 'jobs.start')}
      <PropField label={t('props.button.serverActionParams', { defaultValue: 'Parameters (JSON object; values may use input./param. placeholders)' })}>
        <textarea rows={4} className="apb-prop-code" value={jsonText(raw.serverActionParams)}
          placeholder='{"jobId": "sample", "params": "${input.jobParams}"}'
          onChange={event => setRaw('serverActionParams', event.target.value)} />
      </PropField>
      <PropRow cols={2}>
        {text('resultParam', t('props.button.resultParam', { defaultValue: 'Write result to page parameter' }), 'runId')}
        {text('resultField', t('props.button.resultField', { defaultValue: 'Result field (default: first)' }), 'runId')}
      </PropRow>
      {text('resultVariable', t('props.button.actionResultVariable', { defaultValue: 'Keep whole result as variable (optional)' }), 'operationCheck')}
      {text('confirmText', t('props.button.confirmText', { defaultValue: 'Confirmation question (optional)' }))}
      {text('successText', t('props.button.successText', { defaultValue: 'Success message (optional)' }))}
      <ToggleField label={t('props.button.autoIdempotencyKey', { defaultValue: 'Send a fresh idempotency key per click' })}
        checked={isOn(raw.autoIdempotencyKey)} onChange={checked => setRaw('autoIdempotencyKey', checked)} />
      <ToggleField label={t('props.button.silent', { defaultValue: 'No success message (the page shows the result)' })}
        checked={isOn(raw.silent)} onChange={checked => setRaw('silent', checked)} />
    </PropSection>
  );
};
