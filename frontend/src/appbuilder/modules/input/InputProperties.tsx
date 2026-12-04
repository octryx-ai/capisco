import React from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { InputFieldSection, InputOutputSection, inputSettings, PropField, PropGroup, PropRow, PropSection } from '../../components/props';

/** Text input: field (texts, validation, flags), value & output, prefix/suffix. */
export const InputProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  const isNumber = (p.inputType || 'text') === 'number';
  const textField = (key: string, label: string, placeholder?: string, code = false) => (
    <PropField label={label}>
      <input type="text" value={p[key] || ''} placeholder={placeholder} className={code ? 'apb-prop-mono' : undefined}
        onChange={event => update(key, event.target.value)} />
    </PropField>
  );

  return <>
    <InputFieldSection id="input.field" p={p} update={update} binding placeholder flags={['required', 'readOnly', 'disabled']}>
      <PropField label={t('props.input.fieldType', { defaultValue: 'Field type' })}>
        <select value={p.inputType || 'text'} onChange={event => update('inputType', event.target.value)}>
          <option value="text">{t('props.common.typeText', { defaultValue: 'Text' })}</option>
          <option value="email">{t('props.common.typeEmail', { defaultValue: 'E-mail' })}</option>
          <option value="number">{t('props.common.typeNumber', { defaultValue: 'Number' })}</option>
          <option value="password">{t('props.common.typePassword', { defaultValue: 'Password' })}</option>
        </select>
      </PropField>
      <PropGroup title={t('props.panel.validation', { defaultValue: 'Validation' })}>
        <PropRow cols={isNumber ? 3 : 2}>
          {textField('min', isNumber ? t('props.input.min', { defaultValue: 'Min (value)' }) : t('props.input.minLength', { defaultValue: 'Min (length)' }))}
          {textField('max', isNumber ? t('props.input.max', { defaultValue: 'Max (value)' }) : t('props.input.maxLength', { defaultValue: 'Max (length)' }))}
          {isNumber && textField('step', t('props.common.stepSize', { defaultValue: 'Step size' }))}
        </PropRow>
        {textField('pattern', t('props.input.pattern', { defaultValue: 'Regex pattern (pattern)' }), '[A-Z]{2}[0-9]+', true)}
      </PropGroup>
    </InputFieldSection>
    <InputOutputSection id="input.value" componentId={props.component.id} p={p} update={update} resetKey
      defaultField={<PropField label={t('props.common.defaultValueWithPlaceholders', { defaultValue: 'Default value (placeholders like ${param.x} allowed)' })}>
        <BindingInput value={p.defaultValue || ''} onChange={next => update('defaultValue', next)} />
      </PropField>} />
    <PropSection id="input.appearance" icon={<Palette />} title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={[p.prefix, p.suffix].filter(Boolean).join(' … ') || t('props.panel.none', { defaultValue: 'None' })}>
      <PropRow>
        {textField('prefix', t('props.common.prefix', { defaultValue: 'Prefix' }), 'EUR')}
        {textField('suffix', t('props.common.suffix', { defaultValue: 'Suffix' }), '%')}
      </PropRow>
    </PropSection>
  </>;
};
