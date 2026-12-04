import React from 'react';
import { useTranslation } from 'react-i18next';
import { Braces, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { usePageQueryNames } from '../../hooks/usePageData';
import { DataSourceSection, FieldItem, PropField, SpecSection } from '../../components/props';
import { emptyTextField, joinSet } from '../../components/props/fields/specs/analyticsB';

/** JSON viewer: a record (selection or first row of a page query) or one JSON field of it, shown as a tree. */
export const JsonViewerProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const card = { component, containerId, onUpdateComponent };
  const update = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const source = component.properties?.source || 'selection';

  const fields: FieldItem[] = [
    {
      key: 'field',
      label: t('props.jsonviewer.field', { defaultValue: 'Field holding the JSON content (optional)' }),
      placeholder: t('props.jsonviewer.fieldPlaceholder', { defaultValue: 'e.g. payload_json' }),
      hint: t('props.jsonviewer.fieldHint', { defaultValue: 'Without one the whole record is shown as a tree.' })
    }
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      cols: 3,
      items: [
        { key: 'initialDepth', label: t('props.common.openToDepth', { defaultValue: 'Open to depth' }), placeholder: '1' },
        { key: 'maxDepth', label: t('props.jsonviewer.maxDepth', { defaultValue: 'Max. depth' }), placeholder: '6' },
        { key: 'dataLimit', label: t('props.jsonviewer.maxChildren', { defaultValue: 'Max. children' }), placeholder: '100' }
      ]
    },
    { key: 'rootLabel', label: t('props.jsonviewer.rootLabel', { defaultValue: 'Root label' }), placeholder: 'root' },
    emptyTextField(t, t('props.common.noData', { defaultValue: 'No data' }))
  ];

  return (
    <>
      <DataSourceSection
        id="jsonviewer.data"
        {...card}
        datasets={datasets}
        pageQuery={false}
        selectionSource
        summary={
          source === 'selection'
            ? t('props.common.selectedRow', { defaultValue: 'Selected row' })
            : t('props.jsonviewer.pageQueryOption', { defaultValue: 'Page query: {{name}}', name: source })
        }
        labels={{
          sql: t('props.common.sqlQueryFallbackFirstRowPlaceholders', { defaultValue: 'SQL query (fallback, first row, with ${...} placeholders)' }),
          sqlHint: t('props.jsonviewer.queryHint', { defaultValue: 'Only used when the data source is not the selection.' }),
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      >
        <PropField label={t('props.common.dataSource', { defaultValue: 'Data source' })}>
          <select value={source} onChange={e => update('source', e.target.value)}>
            <option value="selection">{t('props.common.selectedRow', { defaultValue: 'Selected row' })}</option>
            {queryNames.map(n => (
              <option key={n} value={n}>
                {t('props.jsonviewer.pageQueryOption', { defaultValue: 'Page query: {{name}}', name: n })}
              </option>
            ))}
            {source !== 'selection' && !queryNames.includes(source) && (
              <option value={source}>{t('props.jsonviewer.pageQueryOption', { defaultValue: 'Page query: {{name}}', name: source })}</option>
            )}
          </select>
        </PropField>
        <PropField
          label={t('props.jsonviewer.queryNameDirect', { defaultValue: 'Page query name (typed)' })}
          hint={t('props.jsonviewer.queryNameHint', { defaultValue: 'Alternatively enter a query name directly:' })}
        >
          <input
            type="text"
            value={source === 'selection' ? '' : source}
            placeholder={t('props.common.pageQueryNamePlaceholder', { defaultValue: 'Name of the page query' })}
            onChange={e => update('source', e.target.value || 'selection')}
          />
        </PropField>
      </DataSourceSection>
      <SpecSection
        id="jsonviewer.fields"
        defaultOpen
        titleSlot
        icon={<Braces />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        {...card}
        summary={p => p.field || t('props.jsonviewer.summaryWholeRecord', { defaultValue: 'Whole record' })}
      />
      <SpecSection
        id="jsonviewer.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p =>
          joinSet(
            t('props.jsonviewer.summaryDepth', { defaultValue: 'open to {{open}} · max. {{max}}', open: p.initialDepth || '1', max: p.maxDepth || '6' }),
            p.rootLabel
          )
        }
      />
    </>
  );
};
