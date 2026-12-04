import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOptionsSection, InputOutputSection, inputSettings, PropField, SegmentedControl } from '../../components/props';

/** Multi-select: field and presentation, options, value & output. */
export const MultiSelectProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  const mode = p.displayMode === 'checkboxes' ? 'checkboxes' : 'list';

  return <>
    <InputFieldSection id="multiselect.field" p={p} update={update}
      requiredLabel={t('props.multiselect.required', { defaultValue: 'Required field (at least one selection)' })}>
      <SegmentedControl label={t('props.common.display', { defaultValue: 'Display' })} value={mode} layout="stacked"
        onChange={value => update('displayMode', value)}
        options={[
          { value: 'list', label: t('props.multiselect.variantList', { defaultValue: 'List (multiple selection)' }) },
          { value: 'checkboxes', label: t('props.multiselect.variantCheckbox', { defaultValue: 'Checkbox list' }) }
        ]} />
      {mode === 'list' && (
        <PropField label={t('props.multiselect.visibleRows', { defaultValue: 'Visible rows' })}>
          <input type="number" min={2} value={p.size || ''} placeholder="4" onChange={event => update('size', event.target.value)} />
        </PropField>
      )}
    </InputFieldSection>
    <InputOptionsSection id="multiselect.options" p={p} update={update} />
    <InputOutputSection id="multiselect.value" componentId={props.component.id} p={p} update={update}
      defaultField={<PropField label={t('props.multiselect.defaultValues', { defaultValue: 'Default values (comma separated)' })}>
        <input type="text" value={p.defaultValue || ''} placeholder="a,b" onChange={event => update('defaultValue', event.target.value)} />
      </PropField>} />
  </>;
};
