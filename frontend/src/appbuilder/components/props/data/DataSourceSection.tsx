import React from 'react';
import { Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../../../modules/registry';
import { usePageQueryNames } from '../../../hooks/usePageData';
import { PropField } from '../PropField';
import { PropGroup, PropRow } from '../PropRow';
import { PropSection } from '../PropSection';
import { dataSourceSummary } from './dataSourceSummary';
import { WidgetEditorButton } from '../../widgeteditor/WidgetEditorButton';

type Text = React.ReactNode;

export interface DataSourceSectionProps extends Pick<ComponentPropertiesProps, 'component' | 'containerId' | 'onUpdateComponent' | 'datasets'> {
  /** Section key for the remembered open state, e.g. "sankey.data". */
  id: string;
  /** Which parts the widget reads. Page query and own query are on by default. */
  pageQuery?: boolean;
  ownQuery?: boolean;
  rowLimit?: boolean;
  selectionSource?: boolean;
  /** Own query only while no page query is chosen (the page query takes precedence). */
  ownQueryOnlyWithoutPageQuery?: boolean;
  /** The widget's own wording where it has one; the shared wording otherwise. */
  labels?: {
    pageQuery?: Text; pageQueryHint?: Text; pageQueryNone?: Text;
    sql?: Text; sqlHint?: Text; sqlPlaceholder?: string;
    rowLimit?: Text; rowLimitHint?: Text; rowLimitPlaceholder?: string;
    selectionSource?: Text; selectionSourceHint?: Text; selectionSourcePlaceholder?: string;
  };
  /** Collapsed-header text when the widget reads its source from elsewhere too. */
  summary?: string;
  /** Further data settings of the widget, shown at the end of the section. */
  children?: React.ReactNode;
}

/**
 * Where a widget's rows come from (page query, or own dataset + SQL, row limit, selection source), shared by ~30 panels.
 * Writes the same properties they did: queryName, component.dataset, query, dataLimit, listenTo.
 */
export const DataSourceSection: React.FC<DataSourceSectionProps> = ({
  id, component, containerId, onUpdateComponent, datasets = [],
  pageQuery = true, ownQuery = true, rowLimit = false, selectionSource = false,
  ownQueryOnlyWithoutPageQuery = false, labels = {}, summary: summaryOverride, children
}) => {
  const { t } = useTranslation();
  const pageQueryNames = usePageQueryNames();
  const props = component.properties || {};
  const setProperty = (key: string, value: string) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const dataset = String((component as any).dataset || '');
  const setDataset = (value: string) => onUpdateComponent(component.id, containerId, { dataset: value } as any);
  const summary = summaryOverride || dataSourceSummary(component, t as any, { pageQuery, ownQuery, selectionSource });
  const configured = Boolean(props.queryName || props.query || dataset || (!pageQuery && !ownQuery));
  const showOwnQuery = ownQuery && !(ownQueryOnlyWithoutPageQuery && props.queryName);

  return (
    <PropSection id={id} defaultOpen={!configured} icon={<Database />} summary={summary}
      title={t('props.panel.dataSection', { defaultValue: 'Data source' })}>
      {pageQuery && <WidgetEditorButton component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} datasets={datasets} />}
      {pageQuery && (
        <PropField label={labels.pageQuery ?? t('props.common.pageQuery', { defaultValue: 'Page query (central, recommended)' })}
          hint={labels.pageQueryHint ?? t('props.common.pageQueryHint', { defaultValue: 'Queries are maintained in the page settings.' })}>
          {pageQueryNames.length > 0 ? (
            <select value={props.queryName || ''} onChange={event => setProperty('queryName', event.target.value)}>
              <option value="">{labels.pageQueryNone ?? t('props.common.pageQueryOwn', { defaultValue: '-- use own query --' })}</option>
              {pageQueryNames.map(name => <option key={name} value={name}>{name}</option>)}
              {props.queryName && !pageQueryNames.includes(props.queryName) && <option value={props.queryName}>{props.queryName}</option>}
            </select>
          ) : (
            // No page queries known yet: the name can still be typed (it is resolved at run time).
            <input type="text" value={props.queryName || ''} onChange={event => setProperty('queryName', event.target.value)}
              placeholder={t('props.common.pageQueryNamePlaceholder', { defaultValue: 'Name of the page query' })} />
          )}
        </PropField>
      )}
      {showOwnQuery && (
        <PropGroup title={t('props.panel.ownQuery', { defaultValue: 'Own query' })}>
          <PropField label={t('props.common.dataset', { defaultValue: 'Dataset' })}>
            {datasets.length > 0 ? (
              <select value={dataset} onChange={event => setDataset(event.target.value)}>
                <option value="">{t('props.common.datasetChoose', { defaultValue: '-- choose dataset --' })}</option>
                {datasets.map((d: any) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
                {dataset && !datasets.some((d: any) => String(d.id) === dataset) && <option value={dataset}>{dataset}</option>}
              </select>
            ) : (
              <input type="text" value={dataset} onChange={event => setDataset(event.target.value)}
                placeholder={t('props.common.datasetIdPlaceholder', { defaultValue: 'Dataset ID, e.g. 1' })} />
            )}
          </PropField>
          <PropField label={labels.sql ?? t('props.common.sqlQueryParams', { defaultValue: 'SQL query (with ${param.x}/${field} placeholders)' })}
            hint={labels.sqlHint}>
            <textarea className="apb-prop-code" rows={4} value={props.query || ''} placeholder={labels.sqlPlaceholder}
              onChange={event => setProperty('query', event.target.value)} />
          </PropField>
        </PropGroup>
      )}
      {(rowLimit || selectionSource) && (
        <PropRow cols={rowLimit && selectionSource ? 2 : 1}>
          {rowLimit && (
            <PropField label={labels.rowLimit ?? t('props.common.rowLimit', { defaultValue: 'Row limit' })} hint={labels.rowLimitHint}>
              <input type="text" inputMode="numeric" value={props.dataLimit || ''} placeholder={labels.rowLimitPlaceholder ?? '1000'}
                onChange={event => setProperty('dataLimit', event.target.value)} />
            </PropField>
          )}
          {selectionSource && (
            <PropField label={labels.selectionSource ?? t('props.common.selectionSource', { defaultValue: 'Selection source (optional)' })}
              hint={labels.selectionSourceHint}>
              <input type="text" value={props.listenTo || ''} placeholder={labels.selectionSourcePlaceholder ?? 'capiscoSelectedRow'}
                onChange={event => setProperty('listenTo', event.target.value)} />
            </PropField>
          )}
        </PropRow>
      )}
      {children}
    </PropSection>
  );
};
