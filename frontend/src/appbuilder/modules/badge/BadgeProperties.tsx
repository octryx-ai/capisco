import React from 'react';
import { useTranslation } from 'react-i18next';
import { Palette, Tags, Type } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { ColorField, DataSourceSection, IconField, KeyValueEditor, PropField, PropRow, PropSection, PropTitleSlot } from '../../components/props';
import { parseKeyValue } from '../../components/props/keyvalue/keyValue';

/** The runtime's short form: {"01":"#c02f2f"} is a colour, {"01":"Urgent"} a text (BadgeComponent.parseMapping). */
const shortKey = (text: string) => (text.startsWith('#') ? 'color' : 'text');

/** Status chip: where the value comes from, value -> text/colour/icon mapping, look. */
export const BadgeProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const update = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const mapping = parseKeyValue(props.mapping);
  const valueSummary = props.field || props.valueTemplate || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' });
  const mappingSummary = mapping.invalid
    ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
    : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: mapping.entries.length });

  return (
    <>
      <DataSourceSection
        id="badge.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseSelection', { defaultValue: '-- none (use the selection) --' }),
          pageQuery: t('props.common.pageQueryAsContext', { defaultValue: 'Page query as data context (optional)' }),
          sql: t('props.common.sqlQueryFallbackFirstRow', { defaultValue: 'SQL query (fallback, first row)' }),
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      />
      <PropSection id="badge.value" defaultOpen icon={<Type />} title={t('props.badge.sectionValue', { defaultValue: 'Value' })} summary={valueSummary}>
        <PropTitleSlot />
        <PropField label={t('props.common.valueField', { defaultValue: 'Value field' })}>
          <input
            type="text"
            value={props.field || ''}
            placeholder={t('props.badge.fieldPlaceholder', { defaultValue: 'e.g. status_type' })}
            onChange={event => update('field', event.target.value)}
          />
        </PropField>
        <PropField
          label={t('props.badge.valueTemplate', { defaultValue: 'or value template (e.g. ${status})' })}
          hint={t('props.badge.valueTemplateHint', { defaultValue: 'When a field is set it takes precedence over the template.' })}
        >
          <BindingInput value={props.valueTemplate || ''} onChange={next => update('valueTemplate', next)} />
        </PropField>
        <PropField label={t('props.badge.defaultText', { defaultValue: 'Default text (when the value is empty)' })}>
          <BindingInput value={props.defaultText || ''} onChange={next => update('defaultText', next)} />
        </PropField>
        <PropField label={t('props.common.tooltipWithPlaceholders', { defaultValue: 'Tooltip (optional, placeholders allowed)' })}>
          <BindingInput value={props.tooltip || ''} onChange={next => update('tooltip', next)} />
        </PropField>
      </PropSection>
      <PropSection
        id="badge.mapping"
        defaultOpen={mapping.entries.length === 0}
        icon={<Tags />}
        title={t('props.badge.sectionMapping', { defaultValue: 'Mapping' })}
        summary={mappingSummary}
      >
        <KeyValueEditor
          label={t('props.badge.mappingList', { defaultValue: 'Value → text, colour, icon' })}
          hint={t('props.badge.mappingEntryHint', { defaultValue: 'The value "*" applies to every value without its own entry. Labels may be "t:key".' })}
          value={props.mapping || ''}
          onChange={json => update('mapping', json)}
          keyLabel={t('props.badge.mappingKey', { defaultValue: 'Value ("*" = any other)' })}
          keyPlaceholder="01"
          shortKey={shortKey}
          valueColumns={[
            { key: 'text', label: t('props.panel.colLabel', { defaultValue: 'Label' }), omitEmpty: true, placeholder: 't:… / Flagged' },
            { key: 'color', label: t('props.panel.colColour', { defaultValue: 'Colour' }), type: 'color', omitEmpty: true },
            { key: 'icon', label: t('props.badge.colIcon', { defaultValue: 'Icon' }), omitEmpty: true, placeholder: 'AlertTriangle' },
            { key: 'background', label: t('props.badge.colBackground', { defaultValue: 'Background' }), type: 'color', omitEmpty: true }
          ]}
        />
      </PropSection>
      <PropSection
        id="badge.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[props.variant || 'soft', props.size || 'md', props.defaultColor].filter(Boolean).join(' · ')}
      >
        <PropRow>
          <PropField label={t('props.common.display', { defaultValue: 'Display' })}>
            <select value={props.variant || 'soft'} onChange={event => update('variant', event.target.value)}>
              <option value="soft">{t('props.badge.variantSoft', { defaultValue: 'soft (tinted area)' })}</option>
              <option value="solid">{t('props.badge.variantSolid', { defaultValue: 'solid' })}</option>
              <option value="outline">{t('props.badge.variantOutline', { defaultValue: 'outline only' })}</option>
            </select>
          </PropField>
          <PropField label={t('props.common.size', { defaultValue: 'Size' })}>
            <select value={props.size || 'md'} onChange={event => update('size', event.target.value)}>
              <option value="sm">{t('props.common.sizeSmall', { defaultValue: 'small' })}</option>
              <option value="md">{t('props.common.sizeNormal', { defaultValue: 'normal' })}</option>
              <option value="lg">{t('props.common.sizeLarge', { defaultValue: 'large' })}</option>
            </select>
          </PropField>
        </PropRow>
        <ColorField
          label={t('props.badge.defaultColor', { defaultValue: 'Default colour' })}
          value={props.defaultColor || ''}
          fallback="#656c7a"
          resettable
          onChange={next => update('defaultColor', next)}
        />
        <IconField
          label={t('props.badge.defaultIcon', { defaultValue: 'Default icon' })}
          value={props.defaultIcon || ''}
          placeholder={t('props.badge.defaultIconPlaceholder', { defaultValue: 'e.g. Info' })}
          onChange={next => update('defaultIcon', next)}
        />
      </PropSection>
    </>
  );
};
