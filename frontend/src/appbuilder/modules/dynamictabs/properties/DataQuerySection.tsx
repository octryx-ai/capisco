import React, { useEffect, useState } from 'react';
import { Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../../registry';
import { fetchDataSources } from '../../../utils/dataSourceService';
import { PropField, PropSection } from '../../../components/props';

/** The data source the tabs query and the query template ($tabParam = the opened tab's value). */
export const DataQuerySection: React.FC<ComponentPropertiesProps & { updateProperty: (key: string, value: string) => void }> = ({
  component, containerId, onUpdateComponent, dataSources = [], updateProperty
}) => {
  const { t } = useTranslation();
  const [available, setAvailable] = useState<any[]>([]);
  useEffect(() => {
    let current = true;
    fetchDataSources()
      .then(list => { if (current) setAvailable(list); })
      .catch(error => {
        console.error('Error loading data sources:', error);
        if (current && dataSources.length > 0) setAvailable(dataSources);
      });
    return () => { current = false; };
  }, [dataSources]);
  const chosen = available.find(source => String(source.id) === String(component.dataSource || ''));

  return (
    <PropSection id="dynamictabs.data" defaultOpen={!component.dataSource} icon={<Database />}
      title={t('props.dynamictabs.dataSource', { defaultValue: 'Data source' })}
      summary={chosen?.name || component.dataSource || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' })}>
      <PropField label={t('props.dynamictabs.dataSource', { defaultValue: 'Data source' })}
        hint={t('props.dynamictabs.dataSourceHint', { defaultValue: 'Select the data source to query for tab content' })}>
        <select value={component.dataSource || ''} onChange={event => onUpdateComponent(component.id, containerId, { dataSource: event.target.value })}>
          <option value="">{t('props.dynamictabs.selectDataSource', { defaultValue: 'Select a data source' })}</option>
          {available.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
        </select>
      </PropField>
      <PropField label={t('props.dynamictabs.queryTemplate', { defaultValue: 'Query template' })}
        hint={t('props.dynamictabs.queryTemplateHint', { defaultValue: 'Use $tabParam as placeholder for the tab parameter value' })}>
        <textarea className="apb-prop-code" rows={4} value={component.properties?.query || ''} placeholder="SELECT * FROM table WHERE id_field = $tabParam"
          onChange={event => updateProperty('query', event.target.value)} />
      </PropField>
    </PropSection>
  );
};
