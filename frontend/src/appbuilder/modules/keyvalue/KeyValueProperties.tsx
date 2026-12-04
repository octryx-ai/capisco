import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListTree, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, JsonListEditor, SpecSection } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';
import { bindingField, joinSet } from '../../components/props/fields/specs/analyticsB';

/**
 * Key/value list of one record. The field list is edited as rows; plain names in the stored list
 * ("customer_country") stay plain until such a row is edited.
 */
export const KeyValueProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const list = parseJsonList(component.properties?.fields || '', 'field');

  const display: FieldItem[] = [
    { key: 'labelWidth', label: t('props.keyvalue.labelWidth', { defaultValue: 'Label width' }), placeholder: '40%' },
    { kind: 'toggle', key: 'showEmpty', label: t('props.keyvalue.showEmpty', { defaultValue: 'Show empty values' }), defaultOn: true },
    { kind: 'toggle', key: 'striped', label: t('props.keyvalue.striped', { defaultValue: 'Colour the rows alternately' }), defaultOn: true },
    bindingField(set, 'emptyText', t('props.common.emptyText', { defaultValue: 'Empty text' }), {
      placeholder: t('props.keyvalue.emptyPlaceholder', { defaultValue: 'No record selected' })
    })
  ];

  return (
    <>
      <DataSourceSection
        id="keyvalue.data"
        {...card}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseSelection', { defaultValue: '-- none (use the selection) --' }),
          pageQuery: t('props.keyvalue.pageQuery', { defaultValue: 'Page query (preferred, first row)' }),
          sql: t('props.common.sqlQueryFallbackFirstRowPlaceholders', { defaultValue: 'SQL query (fallback, first row, with ${...} placeholders)' }),
          rowLimit: t('props.keyvalue.maxFields', { defaultValue: 'Max. fields' }),
          rowLimitPlaceholder: '100',
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      />
      <SpecSection
        id="keyvalue.fields"
        defaultOpen
        titleSlot
        icon={<ListTree />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={[]}
        {...card}
        summary={() =>
          list.invalid
            ? t('props.record.invalidList', { defaultValue: 'Invalid list' })
            : list.rows.length
              ? t('props.panel.listCount', { defaultValue: '{{count}} entries', count: list.rows.length })
              : t('props.keyvalue.summaryAllFields', { defaultValue: 'All fields of the record' })
        }
      >
        <JsonListEditor
          label={t('props.keyvalue.fieldList', { defaultValue: 'Field list' })}
          value={component.properties?.fields || ''}
          onChange={json => set('fields', json)}
          primitiveKey="field"
          rowsOpen={false}
          newRow={() => ({ field: '' })}
          hint={t('props.keyvalue.fieldsHint', { defaultValue: 'Without one every field of the record is listed. "template" allows placeholders.' })}
          columns={[
            { key: 'field', label: t('props.common.field', { defaultValue: 'Field' }), type: 'field', placeholder: 'amount' },
            {
              key: 'label',
              label: t('props.common.label', { defaultValue: 'Label' }),
              placeholder: t('props.keyvalue.labelPlaceholder', { defaultValue: 'e.g. Amount' }),
              omitEmpty: true
            },
            {
              key: 'template',
              label: t('props.keyvalue.template', { defaultValue: 'Template (optional)' }),
              placeholder: '${amount} ${currency}',
              omitEmpty: true,
              wide: true
            }
          ]}
        />
      </SpecSection>
      <SpecSection
        id="keyvalue.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p =>
          joinSet(
            t('props.keyvalue.summaryLabelWidth', { defaultValue: 'Labels {{width}}', width: p.labelWidth || '40%' }),
            p.striped !== 'false' ? t('props.keyvalue.summaryStriped', { defaultValue: 'striped' }) : '',
            p.showEmpty === 'false' ? t('props.keyvalue.summaryHidesEmpty', { defaultValue: 'hides empty' }) : ''
          )
        }
      />
    </>
  );
};
