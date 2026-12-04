import React from 'react';
import { Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, PropTitleSlot, displayText } from '../../../components/props';
import type { FormSchema } from '../types';

/** Form texts and layout, and the variables it reads from and writes to. */
export const FormSection: React.FC<{ schema: FormSchema; updateSchema: (updates: Partial<FormSchema>) => void }> = ({ schema, updateSchema }) => {
  const { t } = useTranslation();
  const text = (key: 'title' | 'description' | 'submitLabel' | 'prefillVariable' | 'exposeAsVariable', label: string, placeholder?: string) => (
    <PropField label={label}>
      <input type="text" value={schema[key] || ''} placeholder={placeholder} onChange={event => updateSchema({ [key]: event.target.value || undefined })} />
    </PropField>
  );
  return (
    <PropSection
      id="formbuilder.form"
      defaultOpen
      icon={<Type />}
      title={t('props.formbuilder.sectionForm', { defaultValue: 'Form' })}
      summary={[displayText(schema.title, t as any), t('props.formbuilder.summaryColumns', { defaultValue: '{{count}} columns', count: schema.columns ?? 1 })]
        .filter(Boolean)
        .join(' · ')}
    >
      {text('title', t('props.common.title', { defaultValue: 'Title' }))}
      {text('description', t('props.common.description', { defaultValue: 'Description' }))}
      <PropRow>
        {text('submitLabel', t('props.filepicker.buttonText', { defaultValue: 'Button text' }), t('props.formbuilder.submit', { defaultValue: 'Submit' }))}
        <PropField label={t('props.common.columns', { defaultValue: 'Columns' })}>
          <select value={schema.columns ?? 1} onChange={event => updateSchema({ columns: Number(event.target.value) })}>
            {[1, 2, 3].map(n => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </PropField>
      </PropRow>
      <PropRow>
        {text(
          'prefillVariable',
          t('props.formbuilder.prefillVariable', { defaultValue: 'Prefill variable' }),
          t('props.button.dataSourcePlaceholder', { defaultValue: 'e.g. capiscoSelectedRow' })
        )}
        {text(
          'exposeAsVariable',
          t('props.formbuilder.resultVariable', { defaultValue: 'Result variable' }),
          t('props.formbuilder.resultPlaceholder', { defaultValue: 'e.g. lastFormResult' })
        )}
      </PropRow>
      <PropTitleSlot />
    </PropSection>
  );
};
