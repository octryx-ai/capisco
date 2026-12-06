import React from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { usePageQueryNames } from '../../../../hooks/usePageData';
import { PropField, PropGroup, ToggleField } from '../../../../components/props';
import { LinkColumnsEditor } from '../components/LinkColumnsEditor';
import { WidgetEditorButton } from '../../../../components/widgeteditor/WidgetEditorButton';

interface GeneralSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
  fetchColumns: () => Promise<void>;
  isLoadingColumns: boolean;
  dataSources: any[];
  datasets?: any[];
  columns?: string[];
}

/**
 * Where the rows come from (page query, or dataset + own SQL + limit) and the
 * link columns. The filter-panel switch lives in "Filters" now - it wrote the
 * same showFilterPanel there already.
 */
export const GeneralSection: React.FC<GeneralSectionProps> = ({
  component,
  containerId,
  onUpdateComponent,
  fetchColumns,
  isLoadingColumns,
  datasets = [],
  columns = []
}) => {
  const { t } = useTranslation();
  const pageQueryNames = usePageQueryNames();
  const setProperty = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

  return (
    <>
      <PropGroup title={t('props.aggrid.dataSource', { defaultValue: 'Data source' })}>
        <WidgetEditorButton component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} datasets={datasets} />
        {/* Named page query: takes precedence over dataset + own SQL */}
        <PropField
          label={t('editor.pageQuery', { defaultValue: 'Page query (central, recommended)' })}
          hint={t('editor.pageQueryHelpGrid', {
            defaultValue: 'Page queries are defined centrally: Page settings → Queries. A selected page query replaces this widget’s dataset and SQL.'
          })}
        >
          <select value={component.properties?.queryName || ''} onChange={e => setProperty('queryName', e.target.value)}>
            <option value="">{t('editor.useOwnQuery', { defaultValue: '-- use own query --' })}</option>
            {pageQueryNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </PropField>

        <PropField label={t('props.common.dataset', { defaultValue: 'Dataset' })}>
          <select value={component.dataset || ''} onChange={e => onUpdateComponent(component.id, containerId, { dataset: e.target.value })}>
            <option value="">{t('pageQueries.selectDataset', { defaultValue: '-- Select dataset --' })}</option>
            {datasets.map((ds: any) => (
              <option key={ds.id} value={ds.id}>
                {ds.name}
              </option>
            ))}
          </select>
        </PropField>

        {component.dataset ? (
          <>
            {/* Query editor only when a dataset is selected */}
            <PropField label={t('props.aggrid.queryOptional', { defaultValue: 'Query (optional - for additional filtering)' })}>
              <textarea
                className="apb-prop-code"
                rows={6}
                value={component.properties?.query || ''}
                placeholder="Optional: SELECT * FROM table WHERE condition"
                onChange={e => setProperty('query', e.target.value)}
              />
            </PropField>
            <PropField
              label={t('props.dataLimitOptional', { defaultValue: 'Data limit (optional)' })}
              hint={t('props.aggrid.limitHint', { defaultValue: 'Default: unlimited. Set a limit only when you deliberately want to cap the amount of data.' })}
            >
              <input
                type="number"
                value={component.properties?.dataLimit || ''}
                placeholder={t('props.aggrid.limitPlaceholder', { defaultValue: 'Leave empty for unlimited (e.g. 1000)' })}
                onChange={e => setProperty('dataLimit', e.target.value)}
              />
            </PropField>
            <div className="apb-grid-toolbar">
              <button type="button" className="apb-grid-btn apb-prop-button" disabled={isLoadingColumns} onClick={() => fetchColumns()}>
                <RefreshCw size={14} aria-hidden="true" />
                {isLoadingColumns
                  ? t('props.common.loading', { defaultValue: 'Loading...' })
                  : t('props.table.refreshColumns', { defaultValue: 'Refresh the columns' })}
              </button>
              {/* Force a reload of the tile by touching a timestamp */}
              <button type="button" className="apb-grid-btn apb-prop-button" onClick={() => setProperty('_reloadTimestamp', Date.now().toString())}>
                <RefreshCw size={14} aria-hidden="true" /> {t('props.aggrid.reloadTable', { defaultValue: 'Reload the table' })}
              </button>
            </div>
          </>
        ) : (
          <p className="apb-grid-note apb-grid-note--info">
            {t('props.aggrid.datasetHint', {
              defaultValue: 'Choose a dataset. The columns are loaded automatically. A query is only needed for additional filtering.'
            })}
          </p>
        )}
      </PropGroup>

      {/* Link columns: structured editing, the storage format stays linkColumns JSON */}
      <PropGroup title={t('editor.linkColumns', { defaultValue: 'Link columns' })}>
        <LinkColumnsEditor component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} columns={columns} />
        <ToggleField
          label={t('props.aggrid.objectLinks', { defaultValue: 'Link object keys to their object page' })}
          hint={t('props.aggrid.objectLinksHint', {
            defaultValue: 'Columns of the dataset that hold keys of an ontology object type open that object. A configured link column wins.'
          })}
          checked={String(component.properties?.objectLinks) === 'true'}
          onChange={checked => setProperty('objectLinks', checked ? 'true' : '')}
        />
      </PropGroup>
    </>
  );
};
