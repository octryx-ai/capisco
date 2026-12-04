import React from 'react';
import { Database, ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { JsonListEditor, PropField, PropSection, PropTitleSlot } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Form: where it writes (dataset, table, insert/update), its fields and button. */
export const FormProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const update = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const dataset = String((component as any).dataset || '');
  const setDataset = (value: string) => onUpdateComponent(component.id, containerId, { dataset: value } as any);
  const operation = props.operation || 'INSERT';
  const fields = parseJsonList(props.fields || '');

  return (
    <>
      <PropSection
        id="form.target"
        defaultOpen={!dataset || !props.table}
        icon={<Database />}
        title={t('props.form.sectionTarget', { defaultValue: 'Write target' })}
        summary={[dataset && t('props.panel.summaryDataset', { defaultValue: 'Dataset {{id}}', id: dataset }), props.table, operation]
          .filter(Boolean)
          .join(' · ')}
      >
        <PropField label={t('props.form.dataset', { defaultValue: 'Dataset (write target, only local-* allowed)' })}>
          {datasets.length > 0 ? (
            <select value={dataset} onChange={event => setDataset(event.target.value)}>
              <option value="">{t('props.form.datasetNone', { defaultValue: '-- Dataset --' })}</option>
              {datasets.map((d: any) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
              {dataset && !datasets.some((d: any) => String(d.id) === dataset) && <option value={dataset}>{dataset}</option>}
            </select>
          ) : (
            <input
              type="text"
              value={dataset}
              placeholder={t('props.common.datasetId', { defaultValue: 'Dataset ID' })}
              onChange={event => setDataset(event.target.value)}
            />
          )}
        </PropField>
        <PropField label={t('props.form.table', { defaultValue: 'Table' })}>
          <input
            type="text"
            value={props.table || ''}
            placeholder={t('props.form.tablePlaceholder', { defaultValue: 'e.g. mylist' })}
            onChange={event => update('table', event.target.value)}
          />
        </PropField>
        <PropField label={t('props.form.operation', { defaultValue: 'Operation' })}>
          <select value={operation} onChange={event => update('operation', event.target.value)}>
            <option value="INSERT">{t('props.form.operationInsert', { defaultValue: 'INSERT (create new)' })}</option>
            <option value="UPDATE">{t('props.form.operationUpdate', { defaultValue: 'UPDATE (change)' })}</option>
          </select>
        </PropField>
        {props.operation === 'UPDATE' && (
          <PropField label={t('props.form.whereField', { defaultValue: 'WHERE field (key column from the selection)' })}>
            <input
              type="text"
              value={props.whereField || ''}
              placeholder={t('props.form.whereFieldPlaceholder', { defaultValue: 'e.g. listid' })}
              onChange={event => update('whereField', event.target.value)}
            />
          </PropField>
        )}
      </PropSection>
      <PropSection
        id="form.fields"
        defaultOpen
        icon={<ListChecks />}
        title={t('props.panel.formFieldsList', { defaultValue: 'Form fields' })}
        summary={
          fields.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : fields.rows
                .map(row => row.label || row.name)
                .filter(Boolean)
                .join(', ') || t('props.panel.listCount', { defaultValue: '{{count}} entries', count: 0 })
        }
      >
        <PropTitleSlot />
        <JsonListEditor
          label={t('props.panel.formFieldsList', { defaultValue: 'Form fields' })}
          value={props.fields || ''}
          onChange={json => update('fields', json)}
          newRow={() => ({ name: '', label: '', type: 'text' })}
          rowsOpen={false}
          columns={[
            { key: 'name', label: t('props.panel.colName', { defaultValue: 'Name' }) },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            {
              key: 'type',
              label: t('props.panel.colType', { defaultValue: 'Type' }),
              type: 'select',
              options: ['text', 'number', 'date', 'datetime', 'textarea', 'checkbox']
            },
            { key: 'required', label: t('props.panel.colRequired', { defaultValue: 'Required' }), type: 'checkbox' }
          ]}
        />
        <PropField label={t('props.form.buttonText', { defaultValue: 'Button text (optional, "t:key" for i18n)' })}>
          <input
            type="text"
            value={props.submitLabel || ''}
            placeholder={t('props.common.save', { defaultValue: 'Save' })}
            onChange={event => update('submitLabel', event.target.value)}
          />
        </PropField>
      </PropSection>
    </>
  );
};
