import React from 'react';
import { useTranslation } from 'react-i18next';
import { Network, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { emptyTextField, fieldOrTemplate, iconFieldName, joinSet } from '../../components/props/fields/specs/analyticsB';

/** Tree from a parent/child list: id + parent field, a label (field or template), optional icon and root value. */
export const TreeProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'idField', label: t('props.tree.idField', { defaultValue: 'ID field' }), placeholder: 'id' },
        { key: 'parentField', label: t('props.tree.parentField', { defaultValue: 'Parent field' }), placeholder: 'parent_id' }
      ]
    },
    fieldOrTemplate(
      t,
      'labelField',
      t('props.tree.labelField', { defaultValue: 'Label field (or template)' }),
      t('props.tree.labelFieldPlaceholder', { defaultValue: 'e.g. name or ${name} (${type})' })
    ),
    {
      kind: 'row',
      items: [
        iconFieldName(t),
        {
          key: 'rootValue',
          label: t('props.tree.rootValue', { defaultValue: 'Root value (optional)' }),
          placeholder: t('props.tree.rootValuePlaceholder', { defaultValue: 'e.g. 0' })
        }
      ]
    },
    {
      kind: 'note',
      text: t('props.tree.rootValueHint', {
        defaultValue: 'Records without a parent value, with the root value, or with an unknown parent are treated as roots.'
      })
    },
    { kind: 'note', text: t('props.tree.clickHint', { defaultValue: "A click on a node sets the selection and fires 'row-selected'." }) }
  ];
  const display: FieldItem[] = [
    { key: 'initialDepth', label: t('props.common.openToDepth', { defaultValue: 'Open to depth' }), placeholder: '1' },
    emptyTextField(t, t('props.common.noEntries', { defaultValue: 'No entries' }))
  ];

  return (
    <>
      <DataSourceSection
        id="tree.data"
        {...card}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseOwnQuery', { defaultValue: '-- none (use own query) --' }),
          pageQuery: t('props.common.pageQueryPreferred', { defaultValue: 'Page query (preferred)' }),
          sql: t('props.common.sqlQueryFallbackPlaceholders', { defaultValue: 'SQL query (fallback, with ${...} placeholders)' }),
          rowLimit: t('props.tree.maxRecords', { defaultValue: 'Max. records' }),
          rowLimitPlaceholder: '100',
          selectionSource: t('props.common.selectionSourceGlobalPlaceholders', { defaultValue: 'Selection source (global variable for query placeholders)' })
        }}
      />
      <SpecSection
        id="tree.fields"
        defaultOpen
        titleSlot
        icon={<Network />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        {...card}
        summary={p => joinSet([p.idField || 'id', p.parentField || 'parent_id'].join(' → '), p.labelField)}
      />
      <SpecSection
        id="tree.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p => t('props.tree.summaryDepth', { defaultValue: 'open to depth {{depth}}', depth: p.initialDepth || '1' })}
      />
    </>
  );
};
