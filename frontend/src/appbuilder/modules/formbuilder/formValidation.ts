import type { TFunc } from '../../../utils/translateFunction';
import {storedISOToUTCInput} from '../../../components/ui/utcDateTime';
import {fieldZone} from './formFieldZone';
import type {FormFieldDefinition, FormFieldOption, FormSchema} from './types';

export type FormOptionStates = Record<string, {ready: boolean; options: FormFieldOption[]}>;

/** Field errors of the given values; generated and hidden-by-context fields are skipped. */
export function validateFormValues(
  schema: FormSchema,
  current: Record<string, any>,
  optionStates: FormOptionStates,
  fieldShown: (field: FormFieldDefinition) => boolean,
  t: TFunc
): Record<string, string> {
  const nextErrors: Record<string, string> = {};
  schema.fields.forEach(field => {
    if (field.generated || !fieldShown(field)) return;
    const value = current[field.id];
    const empty = value === undefined || value === null || value === ''
      || typeof value === 'string' && !value.trim() || (Array.isArray(value) && value.length === 0);
    if (field.required && empty) nextErrors[field.id] = t('widget.requiredField', { defaultValue: 'Required field' });
    else if (!empty && (field.type === 'select' || field.type === 'multiselect')
      && (Array.isArray(value) ? value : [value]).some(v => !optionStates[field.id].options.some(o => o.value === v)))
      nextErrors[field.id] = t('widget.formbuilder.invalidValue', {defaultValue:'Choose an available value.'});
    else if (!empty && field.datetimeValue === 'iso-utc' && !storedISOToUTCInput(String(value)))
      nextErrors[field.id] = fieldZone(field)
        ? t('widget.formbuilder.invalidZoneTime', {defaultValue:'Choose a valid date and time.'})
        : t('widget.formbuilder.invalidTime', {defaultValue:'Choose a valid UTC date and time.'});
    else if (typeof value === 'string' && field.maxLength && value.length > field.maxLength)
      nextErrors[field.id] = t('widget.formbuilder.tooLong', {defaultValue:'The value is too long.'});
    else if (!empty && field.type === 'number' && (!Number.isFinite(Number(value))
      || field.min !== undefined && Number(value) < field.min || field.max !== undefined && Number(value) > field.max))
      nextErrors[field.id] = t('widget.formbuilder.invalidValue', {defaultValue:'Choose an available value.'});
  });
  return nextErrors;
}
