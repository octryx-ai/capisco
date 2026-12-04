import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import {
  InputFieldSection,
  InputOptionsSection,
  InputOutputSection,
  inputSettings,
  isOn,
  PropField,
  SegmentedControl,
  ToggleField
} from '../../components/props';

/** Select: field, options (list or page query), value & output (state name, page parameter). */
export const SelectProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);

  return (
    <>
      <InputFieldSection id="select.field" p={p} update={update} placeholder={t('props.select.placeholder', { defaultValue: 'Placeholder (empty selection)' })}>
        <SegmentedControl
          label={t('props.select.displayMode', { defaultValue: 'Presentation' })}
          value={p.displayMode === 'buttons' ? 'buttons' : 'dropdown'}
          onChange={value => update('displayMode', value)}
          options={[
            { value: 'dropdown', label: t('props.select.dropdown', { defaultValue: 'Dropdown' }) },
            { value: 'buttons', label: t('props.select.buttons', { defaultValue: 'Buttons' }) }
          ]}
        />
        <SegmentedControl
          label={t('props.select.labelPosition', { defaultValue: 'Label' })}
          value={p.labelPosition === 'inline' || p.labelPosition === 'hidden' ? p.labelPosition : 'above'}
          onChange={value => update('labelPosition', value === 'above' ? undefined : value)}
          hint={p.labelPosition === 'hidden' ? t('props.select.labelHiddenHint', { defaultValue: 'Not shown, still read out by screen readers.' }) : undefined}
          options={[
            { value: 'above', label: t('props.select.labelAbove', { defaultValue: 'Above' }) },
            { value: 'inline', label: t('props.select.labelInline', { defaultValue: 'On the line' }) },
            { value: 'hidden', label: t('props.select.labelHidden', { defaultValue: 'Hidden' }) }
          ]}
        />
        {p.displayMode === 'buttons' && (
          <>
            <SegmentedControl
              label={t('props.select.buttonSize', { defaultValue: 'Button size' })}
              value={p.buttonSize === 'compact' ? 'compact' : 'standard'}
              onChange={value => update('buttonSize', value === 'compact' ? 'compact' : undefined)}
              options={[
                { value: 'standard', label: t('props.select.sizeStandard', { defaultValue: 'Standard' }) },
                { value: 'compact', label: t('props.select.sizeCompact', { defaultValue: 'Compact' }) }
              ]}
            />
            <SegmentedControl
              label={t('props.select.overflow', { defaultValue: 'When the buttons do not fit' })}
              value={p.overflow === 'menu' ? 'menu' : 'wrap'}
              layout="stacked"
              onChange={value => update('overflow', value === 'menu' ? 'menu' : undefined)}
              hint={
                p.overflow === 'menu'
                  ? t('props.select.overflowMenuHint', {
                      defaultValue: 'One line: buttons that do not fit move into a "More" menu at the end; the chosen one always stays visible.'
                    })
                  : undefined
              }
              options={[
                { value: 'wrap', label: t('props.select.overflowWrap', { defaultValue: 'Wrap onto the next line' }) },
                { value: 'menu', label: t('props.select.overflowMenu', { defaultValue: 'One line, the rest in a "More" menu' }) }
              ]}
            />
            {p.overflow === 'menu' && (
              <PropField
                label={t('props.select.maxVisible', { defaultValue: 'At most this many buttons on the line' })}
                hint={t('props.select.maxVisibleHint', { defaultValue: 'Empty = as many as fit.' })}
              >
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={p.maxVisible ?? ''}
                  onChange={event => update('maxVisible', event.target.value ? Number(event.target.value) : undefined)}
                />
              </PropField>
            )}
          </>
        )}
      </InputFieldSection>
      <InputOptionsSection
        id="select.options"
        p={p}
        update={update}
        tenantSource={(tenants, query) =>
          props.onUpdateComponent(props.component.id, props.containerId, {
            properties: { ...props.component.properties, optionsSource: tenants ? 'tenants' : '', optionsQuery: query }
          })
        }
      >
        <ToggleField
          label={t('props.select.selectFirst', { defaultValue: 'Choose the first option when nothing is chosen' })}
          checked={isOn(p.selectFirst)}
          onChange={checked => update('selectFirst', checked)}
        />
      </InputOptionsSection>
      <InputOutputSection
        id="select.value"
        componentId={props.component.id}
        p={p}
        update={update}
        resetKey
        pageParam
        defaultField={
          <PropField label={t('props.common.defaultValueWithPlaceholders', { defaultValue: 'Default value (placeholders like ${param.x} allowed)' })}>
            <input type="text" value={p.defaultValue || ''} onChange={event => update('defaultValue', event.target.value)} />
          </PropField>
        }
      />
    </>
  );
};
