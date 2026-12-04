import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOutputSection, inputSettings, isOn, PropField, PropGroup, PropRow, ToggleField } from '../../components/props';

/** File picker: field with button text and accepted files, output (names; File objects for a follow-up action). */
export const FilePickerProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);

  return (
    <>
      <InputFieldSection id="filepicker.field" p={p} update={update}>
        <PropField label={t('props.filepicker.buttonText', { defaultValue: 'Button text' })}>
          <input
            type="text"
            value={p.buttonLabel || ''}
            placeholder={t('props.filepicker.buttonTextPlaceholder', { defaultValue: 'Choose a file' })}
            onChange={event => update('buttonLabel', event.target.value)}
          />
        </PropField>
        <PropGroup title={t('props.filepicker.filesGroup', { defaultValue: 'Files' })}>
          <PropField label={t('props.filepicker.accept', { defaultValue: 'Accepted types (accept)' })}>
            <input type="text" value={p.accept || ''} placeholder=".pdf,.csv,image/*" onChange={event => update('accept', event.target.value)} />
          </PropField>
          <PropRow>
            <PropField label={t('props.filepicker.maxCount', { defaultValue: 'Max. count (0 = unlimited)' })}>
              <input type="number" min={0} value={p.maxFiles ?? ''} placeholder="0" onChange={event => update('maxFiles', event.target.value)} />
            </PropField>
            <PropField label={t('props.filepicker.maxSizeEach', { defaultValue: 'Max. size per file' })} unit="MB">
              <input type="number" min={0} value={p.maxSizeMb ?? ''} placeholder="0" onChange={event => update('maxSizeMb', event.target.value)} />
            </PropField>
          </PropRow>
          <ToggleField
            label={t('props.common.multiple', { defaultValue: 'Multiple selection' })}
            checked={isOn(p.multiple)}
            onChange={checked => update('multiple', checked)}
          />
        </PropGroup>
      </InputFieldSection>
      <InputOutputSection id="filepicker.value" componentId={props.component.id} p={p} update={update}>
        <p className="apb-prop-note">
          {t('props.filepicker.hint', {
            defaultValue:
              'The widget uploads nothing. The file names are available as ${input.<name>}, the File objects under window.appBuilderInputFiles for a follow-up action.'
          })}
        </p>
      </InputOutputSection>
    </>
  );
};
