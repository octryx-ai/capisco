import React from 'react';
import { ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePageQueryNames } from '../../../hooks/usePageData';
import { JsonListEditor } from '../list/JsonListEditor';
import { parseJsonList } from '../list/jsonList';
import { PropField } from '../PropField';
import { PropRow } from '../PropRow';
import { PropSection } from '../PropSection';
import { InputUpdate } from './inputSettings';

/**
 * "Options" card of select, multi-select and radio group: a fixed list (value
 * and label per option) or a page query that delivers them. Writes options /
 * optionsQuery / labelField / valueField like before.
 */
/** tenantSource: the widget can also offer the tenants the user may see (optionsSource 'tenants'); setSource switches source and query together. */
export const InputOptionsSection: React.FC<{
  id: string;
  p: Record<string, any>;
  update: InputUpdate;
  children?: React.ReactNode;
  tenantSource?: (tenants: boolean, query: string) => void;
}> = ({ id, p, update, children, tenantSource }) => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const list = parseJsonList(p.options || '', 'value');
  const tenants = !!tenantSource && p.optionsSource === 'tenants';
  const summary = tenants
    ? t('props.filterbar.optionsTenants', { defaultValue: 'Tenants the user may see' })
    : p.optionsQuery
      ? t('props.panel.summaryOptionsQuery', { defaultValue: 'From query {{name}}', name: p.optionsQuery })
      : list.invalid
        ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
        : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: list.rows.length });

  return (
    <PropSection
      id={id}
      defaultOpen={!p.options && !p.optionsQuery}
      icon={<ListChecks />}
      title={t('props.panel.optionsList', { defaultValue: 'Options' })}
      summary={summary}
    >
      <PropField label={t('props.panel.optionsSource', { defaultValue: 'Options from' })}>
        <select
          value={tenants ? '@tenants' : p.optionsQuery || ''}
          onChange={event =>
            tenantSource
              ? tenantSource(event.target.value === '@tenants', event.target.value === '@tenants' ? '' : event.target.value)
              : update('optionsQuery', event.target.value)
          }
        >
          <option value="">{t('props.panel.optionsFixed', { defaultValue: 'the list below' })}</option>
          {tenantSource && <option value="@tenants">{t('props.filterbar.optionsTenants', { defaultValue: 'Tenants the user may see' })}</option>}
          {queryNames.map(name => (
            <option key={name} value={name}>
              {t('props.panel.optionsFromQuery', { defaultValue: 'page query {{name}}', name })}
            </option>
          ))}
          {p.optionsQuery && !queryNames.includes(p.optionsQuery) && <option value={p.optionsQuery}>{p.optionsQuery}</option>}
        </select>
      </PropField>
      {p.optionsQuery && !tenants && (
        <PropRow>
          <PropField label={t('props.common.labelField', { defaultValue: 'Label field' })}>
            <input type="text" value={p.labelField || ''} placeholder="label" onChange={event => update('labelField', event.target.value)} />
          </PropField>
          <PropField label={t('props.common.optionValueField', { defaultValue: 'Value field' })}>
            <input type="text" value={p.valueField || ''} placeholder="value" onChange={event => update('valueField', event.target.value)} />
          </PropField>
        </PropRow>
      )}
      {/* The widget falls back to the fixed list while the page query does not exist. */}
      <JsonListEditor
        label={t('props.panel.optionsFixedList', { defaultValue: 'Fixed options' })}
        value={p.options || ''}
        hint={p.optionsQuery ? t('props.panel.optionsFallbackHint', { defaultValue: 'Used only while the page query does not exist.' }) : undefined}
        rowsOpen={!p.optionsQuery}
        onChange={json => update('options', json)}
        primitiveKey="value"
        newRow={() => ({ label: '', value: '' })}
        columns={[
          { key: 'value', label: t('props.panel.colValue', { defaultValue: 'Value' }) },
          { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) }
        ]}
      />
      {children}
    </PropSection>
  );
};
