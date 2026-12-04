import React from 'react';
import { Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, PropTitleSlot, ToggleField } from '../../../components/props';

/** Tab naming, limits, storage and what the user may do with tabs. Shown values fall back to the runtime defaults. */
export const TabSettingsSection: React.FC<{ p: Record<string, any>; updateProperty: (key: string, value: string) => void }> = ({ p, updateProperty }) => {
  const { t } = useTranslation();
  const text = (key: string, fallback: string, label: string) => (
    <PropField label={label}>
      <input type="text" value={p[key] || fallback} onChange={event => updateProperty(key, event.target.value)} />
    </PropField>
  );
  const flag = (key: string, label: string) => (
    <ToggleField label={label} checked={p[key] !== 'false'} onChange={checked => updateProperty(key, checked ? 'true' : 'false')} />
  );

  return (
    <PropSection id="dynamictabs.tabs" defaultOpen icon={<Settings />} title={t('props.dynamictabs.tabSettings', { defaultValue: 'Tab settings' })}
      summary={t('props.dynamictabs.summaryMax', { defaultValue: 'max. {{count}} tabs', count: Number(p.maxTabs || 10) })}>
      <PropTitleSlot />
      <PropRow>
        {text('tabPrefix', 'Tab ', t('props.dynamictabs.tabPrefix', { defaultValue: 'Tab prefix' }))}
        <PropField label={t('props.dynamictabs.maxTabs', { defaultValue: 'Max tabs' })}>
          <input type="number" min="1" max="50" value={p.maxTabs || '10'} onChange={event => updateProperty('maxTabs', event.target.value)} />
        </PropField>
      </PropRow>
      <PropRow>
        {text('defaultTabTitle', 'New Tab', t('props.dynamictabs.defaultTabTitle', { defaultValue: 'Default tab title' }))}
        {text('tabsStorageKey', 'dynamicTabs', t('props.dynamictabs.storageKey', { defaultValue: 'Storage key' }))}
      </PropRow>
      {flag('rememberOpenTabs', t('props.dynamictabs.rememberTabs', { defaultValue: 'Remember open tabs (using browser storage)' }))}
      {flag('allowCloseTabs', t('props.dynamictabs.allowClosing', { defaultValue: 'Allow closing tabs' }))}
      {flag('showAddButton', t('props.dynamictabs.showAddButton', { defaultValue: 'Show add tab button' }))}
    </PropSection>
  );
};
