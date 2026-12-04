import { ArrowRightFromLine, ListTree } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { usePageQueryNames } from '../../hooks/usePageData';
import { PropField, PropRow, PropSection, PropTitleSlot } from '../../components/props';
import { ParameterSchemaEditor } from './ParameterSchemaEditor';
import { parseParameters } from './schema';
import './parameterform.css';

/** The schema the structured editor can show; anything else stays as stored (and is reported). */
const editableFieldsOf = (schema: unknown) => {
  try {
    const fields = JSON.parse(String(schema || '[]'));
    return Array.isArray(fields) &&
      fields.length <= 30 &&
      fields.every(
        field =>
          field &&
          typeof field === 'object' &&
          !Array.isArray(field) &&
          typeof field.name === 'string' &&
          typeof field.label === 'string' &&
          typeof field.type === 'string' &&
          (field.options == null ||
            (Array.isArray(field.options) && field.options.length <= 50 && field.options.every((option: unknown) => typeof option === 'string')))
      )
      ? fields
      : [];
  } catch {
    return [];
  }
};

/** Parameter form: what it is for and where its values go, then where the parameter definitions come from. */
export function ParameterFormProperties({ component, containerId, onUpdateComponent }: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const p = component.properties || {};
  const queries = usePageQueryNames();
  const set = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...p, [key]: value } });
  const text = (key: string, fallback = '') => (
    <PropField key={key} label={t(`parameterform.props.${key}`)}>
      <input type="text" value={p[key] ?? fallback} onChange={event => set(key, event.target.value)} />
    </PropField>
  );
  const editableFields = editableFieldsOf(p.schema);
  const schemaInvalid = !p.queryName && parseParameters(p.schema || '[]') === null;

  return (
    <>
      <PropSection
        id="parameterform.form"
        defaultOpen
        icon={<ArrowRightFromLine />}
        title={t('props.parameterform.sectionForm', { defaultValue: 'Form & output' })}
        summary={[p.mode === 'schema' ? t('parameterform.mode.schema') : t('parameterform.mode.values'), p.stateName || 'jobParams'].join(' · ')}
      >
        <PropField label={t('parameterform.props.mode')}>
          <select value={p.mode || 'values'} onChange={event => set('mode', event.target.value)}>
            <option value="values">{t('parameterform.mode.values')}</option>
            <option value="schema">{t('parameterform.mode.schema')}</option>
          </select>
        </PropField>
        {text('label')}
        <PropField label={t('parameterform.props.stateName')} hint={t('parameterform.publishHint')}>
          <input type="text" value={p.stateName ?? 'jobParams'} onChange={event => set('stateName', event.target.value)} />
        </PropField>
        <PropTitleSlot />
      </PropSection>
      <PropSection
        id="parameterform.schema"
        defaultOpen
        icon={<ListTree />}
        title={t('props.parameterform.sectionSchema', { defaultValue: 'Parameters' })}
        summary={
          p.queryName
            ? `${p.queryName} · ${p.schemaField || 'parameterSchema'}`
            : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: editableFields.length })
        }
      >
        <PropField label={t('parameterform.props.queryName')}>
          <select value={p.queryName || ''} onChange={event => set('queryName', event.target.value)}>
            <option value="">{t('parameterform.staticSchema')}</option>
            {queries.map(query => (
              <option key={query} value={query}>
                {query}
              </option>
            ))}
            {p.queryName && !queries.includes(p.queryName) && <option value={p.queryName}>{p.queryName}</option>}
          </select>
        </PropField>
        {p.queryName ? (
          <>
            {text('selectionParam', 'jobId')}
            <PropRow>
              {text('idField', 'jobId')}
              {text('revisionField', 'revision')}
            </PropRow>
            {text('schemaField', 'parameterSchema')}
            <PropRow>
              {text('enabledField')}
              {text('canRunField')}
            </PropRow>
          </>
        ) : (
          <>
            <p className="apb-prop-note">{t('parameterform.staticHint')}</p>
            <div className="apb-parameter-form">
              <ParameterSchemaEditor fields={editableFields} onChange={fields => set('schema', JSON.stringify(fields))} />
            </div>
            {schemaInvalid && (
              <p role="alert" className="apb-prop-field__error">
                {t('parameterform.schemaInvalid')}
              </p>
            )}
          </>
        )}
      </PropSection>
    </>
  );
}
