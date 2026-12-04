import React, { useMemo } from 'react';
import { ListChecks, Plus, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { FormFieldDefinition, FormSchema } from './types';
import { SAMPLE_FORM_SCHEMA, parseSchema } from './formBuilderSchema';
import { useAppBuilderStore } from '../../store';
import { PropSection, displayText } from '../../components/props';
import { ContextSection } from './properties/ContextSection';
import { FieldCard } from './properties/FieldCard';
import { FormSection } from './properties/FormSection';
import { WorkflowSection } from './properties/WorkflowSection';

/**
 * Properties panel of the form builder: what a submit runs, the form texts,
 * its record context and the fields. The schema is stored as JSON
 * (pretty-printed) in properties.schema.
 */
export const FormBuilderProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore(state => state.pageQueries);
  const pageQueryNames = Object.keys(pageQueries);
  const schema: FormSchema = useMemo(() => parseSchema(String(component.properties?.schema ?? '')) ?? { fields: [] }, [component.properties?.schema]);

  const updateSchema = (updates: Partial<FormSchema>) => {
    const next: FormSchema = { ...schema, ...updates };
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, schema: JSON.stringify(next, null, 2) } });
  };
  const updateField = (index: number, updates: Partial<FormFieldDefinition>) =>
    updateSchema({ fields: schema.fields.map((field, i) => (i === index ? { ...field, ...updates } : field)) });
  const addField = () =>
    updateSchema({
      fields: [
        ...schema.fields,
        {
          id: `field${schema.fields.length + 1}`,
          label: t('props.formbuilder.newField', { defaultValue: 'Field {{n}}', n: schema.fields.length + 1 }),
          type: 'text'
        }
      ]
    });

  return (
    <>
      <WorkflowSection componentId={component.id} schema={schema} updateSchema={updateSchema} />
      <FormSection schema={schema} updateSchema={updateSchema} />
      <ContextSection schema={schema} pageQueryNames={pageQueryNames} updateSchema={updateSchema} />
      <PropSection
        id="formbuilder.fields"
        defaultOpen
        icon={<ListChecks />}
        title={t('props.formbuilder.fieldsCount', { defaultValue: 'Fields ({{count}})', count: schema.fields.length })}
        summary={schema.fields.map(field => displayText(field.label, t as any) || field.id).join(', ')}
      >
        <div className="apb-list-editor">
          {schema.fields.map((field, index) => (
            <FieldCard
              key={index}
              field={field}
              hasContext={!!schema.context}
              pageQueryNames={pageQueryNames}
              onChange={updates => updateField(index, updates)}
              onRemove={() => updateSchema({ fields: schema.fields.filter((_, i) => i !== index) })}
            />
          ))}
          <div className="apb-list-editor__actions">
            <button type="button" className="apb-prop-button" onClick={addField}>
              <Plus size={14} aria-hidden="true" /> {t('props.field', { defaultValue: 'Field' })}
            </button>
            <button
              type="button"
              className="apb-prop-link"
              title={t('props.formbuilder.loadSample', { defaultValue: 'Load a sample form' })}
              onClick={() => updateSchema(SAMPLE_FORM_SCHEMA)}
            >
              <Wand2 size={12} aria-hidden="true" /> {t('props.example', { defaultValue: 'Example' })}
            </button>
          </div>
        </div>
      </PropSection>
    </>
  );
};
