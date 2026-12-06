import { useTranslation } from 'react-i18next';
import { Field, Input } from '../../ui/Field';
import type { SettingField, SettingValues } from './settingFieldModel';

/** Renders a module's form fields; secrets take a variable reference such as ${MAIL_PASSWORD}, never the value. */
export function SettingFieldsForm({ fields, values, onChange, idPrefix }: {
  fields: SettingField[];
  values: SettingValues;
  onChange: (values: SettingValues) => void;
  idPrefix: string;
}) {
  const { t } = useTranslation();
  const set = (name: string, value: string) => onChange({ ...values, [name]: value });
  return (
    <div className="msg-fields">
      {fields.map(field => {
        const id = `${idPrefix}-${field.name}`;
        const value = values[field.name] ?? '';
        const hint = field.type === 'SECRET'
          ? t('messaging.secretHint', { defaultValue: 'A variable reference such as ${MAIL_PASSWORD}; the value is kept under Environment values.' })
          : field.help || undefined;
        return (
          <Field key={field.name} id={id} label={field.label} hint={hint} required={field.required}>
            {field.type === 'SELECT' ? (
              <select className="input" value={value} onChange={e => set(field.name, e.target.value)}>
                {!field.required && <option value="">—</option>}
                {field.options.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : field.type === 'BOOLEAN' ? (
              <select className="input" value={value} onChange={e => set(field.name, e.target.value)}>
                <option value="">—</option>
                <option value="true">{t('messaging.yes', { defaultValue: 'Yes' })}</option>
                <option value="false">{t('messaging.no', { defaultValue: 'No' })}</option>
              </select>
            ) : field.type === 'MULTILINE' ? (
              <textarea className="input" rows={4} value={value} onChange={e => set(field.name, e.target.value)} />
            ) : (
              <Input
                value={value}
                inputMode={field.type === 'NUMBER' ? 'decimal' : undefined}
                placeholder={field.type === 'SECRET' ? '${VARIABLE_NAME}' : field.defaultValue || ''}
                autoComplete="off"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set(field.name, e.target.value)}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}
