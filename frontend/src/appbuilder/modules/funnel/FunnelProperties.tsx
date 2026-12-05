import React from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { JsonListEditor } from '../../components/props/list/JsonListEditor';
import { parseJsonList } from '../../components/props/list/jsonList';
import { numberFormatRow, titleSubtitleItems } from '../../components/props/fields/specs/analyticsA';

/** Funnel: stages as columns (fixed list) or as rows (label + value field), and how they are shown. */
export const FunnelProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.panel.stagesList', { defaultValue: 'Stages' })}
          value={v.stages || ''}
          onChange={json => set('stages', json)}
          newRow={() => ({ label: '', field: '' })}
          hint={t('props.funnel.stagesHint', { defaultValue: 'Leave empty when the stages arrive as ROWS - then set the label and value field below.' })}
          columns={[
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            { key: 'field', label: t('props.panel.colField', { defaultValue: 'Field' }) }
          ]}
        />
      )
    },
    {
      kind: 'row',
      items: [
        {
          key: 'labelField',
          label: t('props.funnel.labelField', { defaultValue: 'Label field (row mode)' }),
          placeholder: t('props.funnel.labelFieldPlaceholder', { defaultValue: 'e.g. stage' })
        },
        {
          key: 'valueField',
          label: t('props.funnel.valueField', { defaultValue: 'Value field (row mode)' }),
          placeholder: t('props.common.egCount', { defaultValue: 'e.g. count' })
        }
      ]
    }
  ];
  const display: FieldItem[] = [
    ...titleSubtitleItems(t, {
      title: t('props.funnel.titlePlaceholder', { defaultValue: 'e.g. checkout path' }),
      subtitle: t('props.funnel.subtitlePlaceholder', { defaultValue: 'e.g. May 2026' })
    }),
    numberFormatRow(t, ['compact', 'integer', 'decimal'], 'compact', '1'),
    {
      key: 'labelWidth',
      kind: 'number',
      unit: 'px',
      min: 40,
      label: t('props.funnel.labelWidth', { defaultValue: 'Label column width' }),
      placeholder: t('props.common.auto', { defaultValue: 'Auto' }),
      hint: t('props.funnel.labelWidthHint', {
        defaultValue: 'Empty = as wide as the longest stage name, at most 40 % of the widget; longer names wrap onto two lines.'
      })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="funnel.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryParams', { defaultValue: 'SQL query (with ${param.x}/${field} placeholders)' }),
          rowLimit: t('props.common.limit', { defaultValue: 'Limit' }),
          selectionSource: t('props.common.selectionFromWindow', { defaultValue: 'Selection from (window variable)' })
        }}
      />
      <SpecSection
        {...card}
        id="funnel.fields"
        defaultOpen
        titleSlot
        icon={<Filter />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => {
          const stages = parseJsonList(v.stages || '');
          return !stages.invalid && stages.rows.length
            ? t('props.funnel.summaryStages', { defaultValue: '{{count}} stages (columns)', count: stages.rows.length })
            : [v.labelField, v.valueField].filter(Boolean).join(' · ');
        }}
      />
      <SpecSection
        {...card}
        id="funnel.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['label', 'format']}
      />
    </>
  );
};

export default FunnelProperties;
