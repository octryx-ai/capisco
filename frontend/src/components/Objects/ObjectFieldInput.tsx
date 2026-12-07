import React from 'react';
import { useTranslation } from 'react-i18next';
import { ObjectChoice } from './ObjectChoice';
import type { ObjectApi } from './objectApi';
import type { FieldInfo } from './objectTypes';

interface ObjectFieldInputProps {
  field: FieldInfo;
  value: string;
  /** What the stored value shows as, e.g. the title of the object an object field points at. */
  shown?: string | null;
  api?: ObjectApi;
  workspace?: string | null;
  onChange: (value: string) => void;
}

/** The input for one record field, chosen by its kind; values travel as text and the server checks them. */
export const ObjectFieldInput: React.FC<ObjectFieldInputProps> = ({ field, value, shown, api, workspace = null, onChange }) => {
  const { t } = useTranslation();
  const common = { id: `objf-${field.key}`, 'aria-label': field.label, disabled: !field.editable };
  switch (field.kind) {
    case 'FLAG':
      return <input type="checkbox" {...common} checked={value === 'true'} onChange={e => onChange(e.target.checked ? 'true' : 'false')} />;
    case 'CHOICE':
      return (
        <select {...common} value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{field.required ? t('objects.fields.choose', { defaultValue: 'Choose…' }) : '–'}</option>
          {(field.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case 'DATE':
      return <input type="date" {...common} value={value} onChange={e => onChange(e.target.value)} />;
    case 'NUMBER':
      return <input inputMode="decimal" {...common} value={value} onChange={e => onChange(e.target.value)} />;
    case 'OBJECT':
      if (api && field.targetType) {
        return <ObjectChoice api={api} workspace={workspace} type={field.targetType} id={common.id} label={field.label} value={value}
          current={shown} disabled={!field.editable} onChange={onChange} />;
      }
      return <input {...common} value={value} placeholder={t('objects.fields.objectId', { defaultValue: 'Id of the object' })}
        onChange={e => onChange(e.target.value)} />;
    case 'USER':
      return <input {...common} value={value} placeholder={t('objects.fields.user', { defaultValue: 'User name' })}
        onChange={e => onChange(e.target.value)} />;
    default:
      return <input {...common} value={value} onChange={e => onChange(e.target.value)} />;
  }
};
