import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, SlidersHorizontal } from 'lucide-react';
import { RecordConfigEditor } from '../RecordConfigEditor';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { bindingField, fieldOrTemplate, iconFieldName, joinSet } from '../../components/props/fields/specs/analyticsB';

/** Timeline of events: time, title and text (fields or templates), extra text fields, colour/icon per event. */
export const TimelineProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'timeField',
          label: t('props.common.timeField', { defaultValue: 'Time field' }),
          placeholder: t('props.timeline.timeFieldPlaceholder', { defaultValue: 'e.g. ts' })
        },
        {
          kind: 'select',
          key: 'timeFormat',
          label: t('props.timeline.timeFormat', { defaultValue: 'Time format' }),
          fallback: 'datetime',
          options: [
            { value: 'datetime', label: t('props.datepicker.modeDateTime', { defaultValue: 'Date + time' }) },
            { value: 'date', label: t('props.datepicker.modeDate', { defaultValue: 'Date' }) },
            { value: 'time', label: t('props.datepicker.modeTime', { defaultValue: 'Time' }) },
            { value: 'raw', label: t('props.timeline.timeFormatRaw', { defaultValue: 'Raw value' }) }
          ]
        }
      ]
    },
    fieldOrTemplate(
      t,
      'titleField',
      t('props.timeline.titleField', { defaultValue: 'Title field (or template)' }),
      t('props.timeline.titleFieldPlaceholder', { defaultValue: 'e.g. event_name' }),
      false
    ),
    fieldOrTemplate(
      t,
      'textField',
      t('props.timeline.textField', { defaultValue: 'Text field (or template)' }),
      t('props.timeline.textFieldPlaceholder', { defaultValue: 'e.g. description or ${amount} ${currency}' })
    ),
    {
      kind: 'row',
      items: [
        {
          key: 'colorField',
          label: t('props.timeline.colorField', { defaultValue: 'Colour field (optional)' }),
          placeholder: t('props.common.egColor', { defaultValue: 'e.g. colour' })
        },
        iconFieldName(t)
      ]
    },
    {
      key: 'statusField',
      label: t('props.timeline.statusField', { defaultValue: 'Status field (optional)' }),
      placeholder: 'status',
      hint: t('props.timeline.statusFieldHint', {
        defaultValue: 'Outline look: the status as shape and colour on the icon plus a pill (failed, rejected, approved ...).'
      })
    },
    {
      kind: 'custom',
      render: props => (
        <RecordConfigEditor
          extraInputs={[
            { key: 'literal', label: 'Preserve original text', type: 'checkbox' },
            { key: 'previousField', label: 'Only show when different from field', type: 'field' }
          ]}
          configKey="fields"
          value={props.textFields || '[]'}
          label={t('props.timeline.textFields')}
          queryName={props.queryName}
          onChange={value => set('textFields', value)}
        />
      )
    }
  ];

  const display: FieldItem[] = [
    {
      kind: 'segmented',
      key: 'timelineStyle',
      label: t('props.timeline.look', { defaultValue: 'Look' }),
      fallback: 'classic',
      options: [
        { value: 'outline', label: t('props.timeline.lookOutline', { defaultValue: 'Outline' }) },
        { value: 'classic', label: t('props.timeline.lookClassic', { defaultValue: 'Classic' }) }
      ],
      hint: t('props.timeline.lookHint', {
        defaultValue: 'Outline: day headers, line icons on light discs, status as shape and pill - the look of the event timeline and the graph.'
      })
    },
    {
      kind: 'segmented',
      key: 'sortOrder',
      label: t('props.common.sortOrder', { defaultValue: 'Sort order' }),
      fallback: 'desc',
      options: [
        { value: 'desc', label: t('props.timeline.newestFirst', { defaultValue: 'Newest first' }) },
        { value: 'asc', label: t('props.timeline.oldestFirst', { defaultValue: 'Oldest first' }) }
      ]
    },
    { kind: 'toggle', key: 'includeYear', label: t('workbench.includeYear') },
    {
      key: 'timeZone',
      label: t('props.record.timeZone', { defaultValue: 'Display time zone' }),
      placeholder: 'Europe/Paris',
      hint: t('props.record.timeZoneHint', { defaultValue: 'IANA name, e.g. Europe/Paris. Empty: the browser time zone.' })
    },
    { kind: 'color', key: 'defaultColor', label: t('props.badge.defaultColor', { defaultValue: 'Default colour' }), fallback: '#2f5ba8' },
    bindingField(set, 'emptyText', t('props.common.emptyText', { defaultValue: 'Empty text' }), {
      placeholder: t('props.timeline.noEvents', { defaultValue: 'No events' })
    })
  ];

  return (
    <>
      <DataSourceSection
        id="timeline.data"
        {...card}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseOwnQuery', { defaultValue: '-- none (use own query) --' }),
          pageQuery: t('props.common.pageQueryPreferred', { defaultValue: 'Page query (preferred)' }),
          sql: t('props.common.sqlQueryFallbackPlaceholders', { defaultValue: 'SQL query (fallback, with ${...} placeholders)' }),
          rowLimit: t('props.timeline.maxEvents', { defaultValue: 'Max. events' }),
          rowLimitPlaceholder: '100',
          selectionSource: t('props.common.selectionSourceGlobalPlaceholders', { defaultValue: 'Selection source (global variable for query placeholders)' })
        }}
      />
      <SpecSection
        id="timeline.fields"
        defaultOpen
        titleSlot
        icon={<Clock />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        {...card}
        summary={p => joinSet(p.timeField, p.titleField)}
      />
      <SpecSection
        id="timeline.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p =>
          joinSet(
            p.timelineStyle === 'outline' ? t('props.timeline.lookOutline', { defaultValue: 'Outline' }) : '',
            p.sortOrder === 'asc'
              ? t('props.timeline.oldestFirst', { defaultValue: 'Oldest first' })
              : t('props.timeline.newestFirst', { defaultValue: 'Newest first' }),
            p.timeZone
          )
        }
      />
    </>
  );
};
