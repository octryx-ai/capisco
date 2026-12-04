import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection, ToggleField } from '../../../../components/props';
import { isOn, jsonText } from '../options';
import type { ButtonConfigApi } from '../useButtonConfig';

/** Navigation and page parameters the click changes. */
export const PageActionSection: React.FC<{ api: ButtonConfigApi }> = ({ api }) => {
  const { t } = useTranslation();
  const { raw, setRaw } = api;
  const summary =
    [
      raw.navigateTo ? `→ ${raw.navigateTo}` : '',
      jsonText(raw.setParams) ? t('props.button.summarySetsParams', { defaultValue: 'sets parameters' }) : '',
      isOn(raw.refreshQueries) ? t('props.button.summaryReloads', { defaultValue: 'reloads queries' }) : ''
    ]
      .filter(Boolean)
      .join(' · ') || t('props.panel.none', { defaultValue: 'None' });

  return (
    <PropSection
      id="button.pageAction"
      icon={<ArrowRightLeft />}
      title={t('props.button.sectionPageAction', { defaultValue: 'Page action' })}
      summary={summary}
    >
      <PropField label={t('props.button.navigateTo', { defaultValue: 'Go to page (page id or path)' })}>
        <input
          type="text"
          value={String(raw.navigateTo || '')}
          placeholder="235 · /analytics/detail"
          onChange={event => setRaw('navigateTo', event.target.value)}
        />
      </PropField>
      <PropField label={t('props.button.navigateParams', { defaultValue: 'Page parameters (JSON; values may reference row.<field>)' })}>
        <textarea
          rows={3}
          className="apb-prop-code"
          value={jsonText(raw.navigateParams)}
          placeholder='{"modelResultId": "{{row.bindingId}}"}'
          onChange={event => setRaw('navigateParams', event.target.value)}
        />
      </PropField>
      <PropField label={t('props.button.setParams', { defaultValue: 'Set page parameters here (JSON; values may reference row.<field>, empty removes)' })}>
        <textarea
          rows={2}
          className="apb-prop-code"
          value={jsonText(raw.setParams)}
          placeholder='{"modelActionId": "{{row.templateId}}"}'
          onChange={event => setRaw('setParams', event.target.value)}
        />
      </PropField>
      <ToggleField
        label={t('props.button.refreshQueries', { defaultValue: 'Reload the page queries' })}
        checked={isOn(raw.refreshQueries)}
        onChange={checked => setRaw('refreshQueries', checked)}
      />
    </PropSection>
  );
};
