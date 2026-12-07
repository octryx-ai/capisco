import { useTranslation } from 'react-i18next';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';
import type { SettingField, SettingValues } from './settingFieldModel';
import { optionParts } from './settingFieldModel';

/** Renders a module's form fields; secrets take a variable reference such as ${MAIL_PASSWORD}, never the value. */
export function SettingFieldsForm({ fields, values, onChange, idPrefix, workspaces = [] }: {
  fields: SettingField[];
  values: SettingValues;
  onChange: (values: SettingValues) => void;
  idPrefix: string;
  workspaces?: { id: number; name: string }[];
}) {
  const { t } = useTranslation();
  const set = (name: string, value: string) => onChange({ ...values, [name]: value });
  return (
    <CxFieldGrid>
      {fields.map(field => {
        const id = `${idPrefix}-${field.name}`;
        const value = values[field.name] ?? '';
        const help = field.type === 'SECRET'
          ? t('messaging.secretHintShort', { defaultValue: 'Variable, e.g. ${MAIL_PASSWORD}' })
          : field.help || undefined;
        return (
          <CxField key={field.name} label={field.label} htmlFor={id} required={field.required} help={help}
                   span={field.type === 'MULTILINE' ? 2 : 1}>
            {field.type === 'SELECT' ? (
              <select id={id} className="cx-dlg-input" value={value} onChange={e => set(field.name, e.target.value)}>
                {!field.required && <option value="">—</option>}
                {field.options.map(optionParts).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : field.type === 'WORKSPACE' ? (
              <select id={id} className="cx-dlg-input" value={value} onChange={e => set(field.name, e.target.value)}>
                {!field.required && <option value="">—</option>}
                {field.required && !value && <option value="">{t('messaging.chooseWorkspace', { defaultValue: 'Choose a workspace' })}</option>}
                {workspaces.map(w => <option key={w.id} value={String(w.id)}>{w.name}</option>)}
              </select>
            ) : field.type === 'BOOLEAN' ? (
              <select id={id} className="cx-dlg-input" value={value} onChange={e => set(field.name, e.target.value)}>
                <option value="">—</option>
                <option value="true">{t('messaging.yes', { defaultValue: 'Yes' })}</option>
                <option value="false">{t('messaging.no', { defaultValue: 'No' })}</option>
              </select>
            ) : field.type === 'MULTILINE' ? (
              <textarea id={id} className="cx-dlg-input" rows={4} value={value} onChange={e => set(field.name, e.target.value)} />
            ) : (
              <input id={id} className="cx-dlg-input" value={value} autoComplete="off"
                     inputMode={field.type === 'NUMBER' ? 'decimal' : undefined}
                     placeholder={field.type === 'SECRET' ? '${VARIABLE_NAME}' : field.defaultValue || ''}
                     onChange={e => set(field.name, e.target.value)} />
            )}
          </CxField>
        );
      })}
    </CxFieldGrid>
  );
}
