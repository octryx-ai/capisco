import React from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldInfo } from './objectTypes';

interface ObjectFieldInputProps {
  field: FieldInfo;
  value: string;
  onChange: (value: string) => void;
}

/** The input for one record field, chosen by its kind; values travel as text and the server checks them. */
export const ObjectFieldInput: React.FC<ObjectFieldInputProps> = ({ field, value, onChange }) => {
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
      return <input {...common} value={value} placeholder={t('objects.fields.objectId', { defaultValue: 'Id of the object' })}
        onChange={e => onChange(e.target.value)} />;
    case 'USER':
      return <input {...common} value={value} placeholder={t('objects.fields.user', { defaultValue: 'User name' })}
        onChange={e => onChange(e.target.value)} />;
    default:
      return <input {...common} value={value} onChange={e => onChange(e.target.value)} />;
  }
};
