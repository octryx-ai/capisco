import React from 'react';
import { Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../../../registry';
import { usePageQueryNames } from '../../../../hooks/usePageData';
import { PropField, PropGroup, PropSection } from '../../../../components/props';

/**
 * Where the shown record comes from: a named page query (preferred), else the
 * table's own detail query per selection, else the selected row itself.
 */
export const DataSection: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const pageQueryNames = usePageQueryNames();
  const p = component.properties || {};
  const set = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const summary = p.queryName
    ? t('editor.dataSummaryPageQuery', { defaultValue: 'Page query: {{name}}', name: p.queryName })
    : p.detailQuery
      ? t('editor.dataSummaryDetail', { defaultValue: 'Detail query' })
      : t('editor.dataSummaryNone', { defaultValue: 'Not configured' });
  return (
    <PropSection id="cvt.data" icon={<Database />} title={t('editor.dataSection', { defaultValue: 'Data source' })} summary={summary}>
      <PropField label={t('editor.pageQuery', { defaultValue: 'Page query (central, recommended)' })}
        hint={t('editor.pageQueryHelp', { defaultValue: 'Page queries are defined centrally: Page settings → Queries. One query can feed several widgets.' })}>
        <select value={p.queryName || ''} onChange={event => set('queryName', event.target.value)}>
          <option value="">{t('editor.useOwnQuery', { defaultValue: '-- use own query --' })}</option>
          {pageQueryNames.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </PropField>
      <PropGroup title={t('editor.detailQuery', { defaultValue: 'Detail query (optional)' })}>
        <PropField label={t('editor.datasetId', { defaultValue: 'Dataset ID' })}>
          <input type="text" value={p.dataset || ''} placeholder={t('props.contentViewTable.datasetPlaceholder', { defaultValue: 'e.g. 1' })}
            onChange={event => set('dataset', event.target.value)} />
        </PropField>
        <PropField label={t('editor.detailQueryHelp', { defaultValue: 'SQL with ${field}/${param.x} placeholders; the first result row is displayed' })}>
          <textarea className="apb-prop-code" rows={5} value={p.detailQuery || ''}
            placeholder={"SELECT * FROM customers WHERE id = '${customer_id}'"}
            onChange={event => set('detailQuery', event.target.value)} />
        </PropField>
      </PropGroup>
    </PropSection>
  );
};
