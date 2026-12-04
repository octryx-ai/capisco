import React from 'react';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, ToggleField } from '../../../components/props';
import type { FormFieldDefinition, FormFieldType } from '../types';
import { pairsFromText, pairsText } from './pairs';

export const FIELD_TYPES: FormFieldType[] = [
  'hidden',
  'text',
  'textarea',
  'number',
  'date',
  'datetime',
  'select',
  'multiselect',
  'toggle',
  'slider',
  'rating',
  'tags',
  'autocomplete'
];
const CHOICE_TYPES = ['select', 'multiselect', 'autocomplete'];

/**
 * One field of the form: id, label, type, required, width; its default or
 * context source; the type's own settings (generated id, UTC time, choices).
 * A type change clears the settings the new type cannot use.
 */
export const FieldCard: React.FC<{
  field: FormFieldDefinition;
  hasContext: boolean;
  pageQueryNames: string[];
  onChange: (updates: Partial<FormFieldDefinition>) => void;
  onRemove: () => void;
}> = ({ field, hasContext, pageQueryNames, onChange, onRemove }) => {
  const { t } = useTranslation();
  const choices = CHOICE_TYPES.includes(field.type);

  return (
    <div className="apb-list-row" data-open="true">
      <div className="apb-list-row__head">
        <span className="apb-list-row__title">
          <span>{field.label || field.id}</span>
        </span>
        <button
          type="button"
          className="apb-props-iconbutton"
          aria-label={t('props.formbuilder.removeField', { defaultValue: 'Remove the field' })}
          title={t('props.formbuilder.removeField', { defaultValue: 'Remove the field' })}
          onClick={onRemove}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div className="apb-list-row__body">
        <PropRow>
          <PropField label="ID">
            <input type="text" value={field.id} onChange={event => onChange({ id: event.target.value })} />
          </PropField>
          <PropField label={t('props.common.label', { defaultValue: 'Label' })}>
            <input type="text" value={field.label} onChange={event => onChange({ label: event.target.value })} />
          </PropField>
        </PropRow>
        <PropRow>
          <PropField label={t('props.panel.colType', { defaultValue: 'Type' })}>
            <select
              value={field.type}
              onChange={event => {
                const type = event.target.value as FormFieldType;
                const keepChoices = CHOICE_TYPES.includes(type);
                onChange({
                  type,
                  generated: type === 'hidden' ? field.generated : undefined,
                  datetimeValue: type === 'datetime' ? field.datetimeValue : undefined,
                  timeZone: type === 'datetime' ? field.timeZone : undefined,
                  optionsQuery: keepChoices ? field.optionsQuery : undefined,
                  optionsContextField: keepChoices ? field.optionsContextField : undefined,
                  optionsContextMatch: keepChoices ? field.optionsContextMatch : undefined
                });
              }}
            >
              {FIELD_TYPES.map(type => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </PropField>
          <PropField label={t('props.formbuilder.columnWidth', { defaultValue: 'Column width' })}>
            <select value={field.columnSpan ?? 1} onChange={event => onChange({ columnSpan: Number(event.target.value) })}>
              {[1, 2, 3].map(n => (
                <option key={n} value={n}>
                  {n}sp
                </option>
              ))}
            </select>
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.formbuilder.requiredShort', { defaultValue: 'Required' })}
          checked={Boolean(field.required)}
          onChange={checked => onChange({ required: checked })}
        />
        <ToggleField
          label={t('props.formbuilder.readOnly', { defaultValue: 'Read only' })}
          checked={!!field.readOnly}
          onChange={checked => onChange({ readOnly: checked })}
        />
        <PropField label={t('props.formbuilder.defaultValue', { defaultValue: 'Default value' })}>
          <input
            type="text"
            value={field.defaultValue ?? ''}
            disabled={!!field.contextField || !!field.generated}
            onChange={event => onChange({ defaultValue: event.target.value || undefined })}
          />
        </PropField>
        {hasContext && (
          <PropField label={t('props.formbuilder.contextField', { defaultValue: 'Read value from context field' })}>
            <input
              type="text"
              value={field.contextField || ''}
              disabled={!!field.generated}
              onChange={event => onChange({ contextField: event.target.value || undefined })}
            />
          </PropField>
        )}
        {field.type === 'hidden' && (
          <ToggleField
            label={t('props.formbuilder.commandId', { defaultValue: 'Generate stable command ID for retries' })}
            checked={field.generated === 'commandId'}
            onChange={checked => onChange({ generated: checked ? 'commandId' : undefined, contextField: undefined, defaultValue: undefined })}
          />
        )}
        {field.type === 'datetime' && (
          <ToggleField
            label={t('props.formbuilder.utcTime', { defaultValue: 'Display UTC and send ISO timestamp' })}
            checked={field.datetimeValue === 'iso-utc'}
            onChange={checked => onChange({ datetimeValue: checked ? 'iso-utc' : undefined, timeZone: checked ? field.timeZone : undefined })}
          />
        )}
        {field.type === 'datetime' && field.datetimeValue === 'iso-utc' && (
          <PropField label={t('props.formbuilder.timeZone', { defaultValue: 'Display and input time zone (e.g. Europe/Paris; empty = UTC)' })}>
            <input
              type="text"
              value={field.timeZone || ''}
              placeholder="Europe/Paris"
              onChange={event => onChange({ timeZone: event.target.value.trim() || undefined })}
            />
          </PropField>
        )}
        {choices && (
          <>
            <PropField label={t('props.formbuilder.optionsQuery', { defaultValue: 'Choices query' })}>
              <select
                value={field.optionsQuery || ''}
                onChange={event =>
                  onChange({
                    optionsQuery: event.target.value || undefined,
                    optionsContextField: event.target.value ? undefined : field.optionsContextField,
                    optionsContextMatch: event.target.value ? field.optionsContextMatch : undefined
                  })
                }
              >
                <option value="">{t('props.formbuilder.staticOptions', { defaultValue: 'Configured choices' })}</option>
                {field.optionsQuery && !pageQueryNames.includes(field.optionsQuery) && <option value={field.optionsQuery}>{field.optionsQuery}</option>}
                {pageQueryNames.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </PropField>
            {hasContext && (
              <PropField label={t('props.formbuilder.optionsContextField', { defaultValue: 'Choices from context array' })}>
                <input
                  type="text"
                  disabled={!!field.optionsQuery}
                  value={field.optionsContextField || ''}
                  onChange={event => onChange({ optionsContextField: event.target.value || undefined })}
                />
              </PropField>
            )}
            {field.optionsQuery && (
              <>
                <PropRow>
                  <PropField label={t('props.formbuilder.optionsValue', { defaultValue: 'Value field' })}>
                    <input type="text" value={field.optionsValueField || 'value'} onChange={event => onChange({ optionsValueField: event.target.value })} />
                  </PropField>
                  <PropField label={t('props.formbuilder.optionsLabel', { defaultValue: 'Label field' })}>
                    <input type="text" value={field.optionsLabelField || 'label'} onChange={event => onChange({ optionsLabelField: event.target.value })} />
                  </PropField>
                </PropRow>
                {hasContext && (
                  <PropField label={t('props.formbuilder.optionsMatch', { defaultValue: 'Choice scope (choice field=context field)' })}>
                    <input
                      type="text"
                      key={JSON.stringify(field.optionsContextMatch)}
                      defaultValue={pairsText(field.optionsContextMatch)}
                      onBlur={event => onChange({ optionsContextMatch: pairsFromText(event.target.value) })}
                    />
                  </PropField>
                )}
              </>
            )}
            <PropField label={t('props.formbuilder.options', { defaultValue: 'Options (label=value, comma separated)' })}>
              <input
                type="text"
                placeholder={t('props.formbuilder.optionsPlaceholder', { defaultValue: 'Active=active, Inactive=inactive' })}
                defaultValue={(field.options || []).map(o => `${o.label}=${o.value}`).join(', ')}
                onBlur={event =>
                  onChange({
                    options: event.target.value
                      .split(',')
                      .map(pair => {
                        const [label, value] = pair.split('=').map(s => s.trim());
                        return label ? { label, value: value || label } : null;
                      })
                      .filter(Boolean) as any
                  })
                }
              />
            </PropField>
          </>
        )}
      </div>
    </div>
  );
};
