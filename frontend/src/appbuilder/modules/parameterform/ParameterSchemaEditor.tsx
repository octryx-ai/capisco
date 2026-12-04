import { useTranslation } from 'react-i18next';
import { PARAMETER_TYPES, type ParameterDefinition } from './schema';

/** The same schema controls serve Builder properties and runtime ADMIN registration. */
export function ParameterSchemaEditor({
  fields,
  disabled = false,
  onChange
}: {
  fields: ParameterDefinition[];
  disabled?: boolean;
  onChange: (fields: ParameterDefinition[]) => void;
}) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<ParameterDefinition>) => onChange(fields.map((field, i) => (i === index ? { ...field, ...patch } : field)));
  return (
    <>
      {fields.map((field, index) => (
        <fieldset key={index} className="apb-parameter-schema-row" disabled={disabled}>
          <div className="apb-parameter-row-head">
            <strong>{field.label || t('parameterform.parameter', { number: index + 1 })}</strong>
            <button type="button" onClick={() => onChange(fields.filter((_, i) => i !== index))}>
              {t('parameterform.remove')}
            </button>
          </div>
          <div className="apb-parameter-grid">
            <label>
              {t('parameterform.name')}
              <input value={field.name} maxLength={64} onChange={event => update(index, { name: event.target.value })} />
            </label>
            <label>
              {t('parameterform.label')}
              <input value={field.label} maxLength={200} onChange={event => update(index, { label: event.target.value })} />
            </label>
            <label>
              {t('parameterform.type')}
              <select
                value={field.type}
                onChange={event => update(index, { type: event.target.value as ParameterDefinition['type'], options: [], defaultValue: '' })}
              >
                {PARAMETER_TYPES.map(type => (
                  <option key={type} value={type}>
                    {t(`parameterform.type.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('parameterform.default')}
              {field.type === 'boolean' || field.type === 'enum' ? (
                <select value={field.defaultValue ?? ''} onChange={event => update(index, { defaultValue: event.target.value })}>
                  <option value="">{t('parameterform.noDefault')}</option>
                  {(field.type === 'boolean' ? ['true', 'false'] : field.options || []).map(option => (
                    <option key={option} value={option}>
                      {field.type === 'boolean' ? t(`parameterform.${option}`) : option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type === 'string' ? 'text' : 'number'}
                  step={field.type === 'integer' ? '1' : 'any'}
                  value={field.defaultValue ?? ''}
                  maxLength={2000}
                  onChange={event => update(index, { defaultValue: event.target.value })}
                />
              )}
            </label>
            {field.type === 'string' && (
              <label>
                {t('parameterform.maxLength')}
                <input
                  type="number"
                  min="1"
                  max="2000"
                  step="1"
                  value={field.maxLength ?? 200}
                  onChange={event => update(index, { maxLength: Number(event.target.value) })}
                />
              </label>
            )}
          </div>
          <label className="apb-parameter-check">
            <input type="checkbox" checked={field.required} onChange={event => update(index, { required: event.target.checked })} />
            {t('parameterform.required')}
          </label>
          {field.type === 'enum' && (
            <div className="apb-parameter-form">
              <strong>{t('parameterform.options')}</strong>
              {(field.options || []).map((option, i) => (
                <div className="apb-parameter-row-head" key={i}>
                  <label>
                    {t('parameterform.option', { number: i + 1 })}
                    <input
                      value={option}
                      maxLength={200}
                      onChange={event => update(index, { options: field.options!.map((value, j) => (i === j ? event.target.value : value)) })}
                    />
                  </label>
                  <button type="button" onClick={() => update(index, { options: field.options!.filter((_, j) => i !== j) })}>
                    {t('parameterform.remove')}
                  </button>
                </div>
              ))}
              <button type="button" disabled={(field.options?.length || 0) >= 50} onClick={() => update(index, { options: [...(field.options || []), ''] })}>
                {t('parameterform.addOption')}
              </button>
            </div>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={disabled || fields.length >= 30}
        onClick={() => onChange([...fields, { name: '', label: '', type: 'string', required: false, defaultValue: '', maxLength: 200 }])}
      >
        {t('parameterform.add')}
      </button>
      {fields.length === 0 && <p className="apb-parameter-notice">{t('parameterform.noParameters')}</p>}
    </>
  );
}
