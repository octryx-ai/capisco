import React, { useId } from 'react';
import type { JsonRow } from './jsonList';

export interface ListColumn {
  key: string;
  label: string;
  /** field = text with the known source fields as suggestions. */
  type?: 'text' | 'number' | 'checkbox' | 'select' | 'field' | 'textarea' | 'color';
  /** select: values, or value/label pairs. The first is shown while the key is unset. */
  options?: Array<string | { value: string; label: string }>;
  placeholder?: string;
  hint?: string;
  /** Takes the full row width. */
  wide?: boolean;
  /** number: stored as a number (default) or as the typed text. */
  numberAs?: 'number' | 'string';
  /** Remove the key instead of storing an empty value. */
  omitEmpty?: boolean;
  /** Hidden for this row (e.g. decimals when the format decides them). */
  hidden?: (row: JsonRow) => boolean;
}

const optionValue = (option: string | { value: string; label: string }) => (typeof option === 'string' ? option : option.value);
const optionLabel = (option: string | { value: string; label: string }) => (typeof option === 'string' ? option : option.label);

/** One setting of one row: label bound to its control, the value written back as the column says. */
export const ListCell: React.FC<{
  column: ListColumn;
  row: JsonRow;
  datalistId?: string;
  onChange: (next: JsonRow) => void;
}> = ({ column, row, datalistId, onChange }) => {
  const id = useId();
  const set = (value: unknown) => {
    const next = { ...row };
    if (column.omitEmpty && (value === '' || value === undefined || value === false)) delete next[column.key];
    else next[column.key] = value;
    onChange(next);
  };
  const value = row[column.key];

  if (column.type === 'checkbox') {
    return (
      <div className="apb-list-cell apb-list-cell--check">
        <input id={id} type="checkbox" checked={value === true} onChange={event => set(event.target.checked)} />
        <label htmlFor={id}>{column.label}</label>
      </div>
    );
  }
  let control: React.ReactNode;
  if (column.type === 'select') {
    const first = column.options?.length ? optionValue(column.options[0]) : '';
    control = (
      <select id={id} value={value || first} onChange={event => set(event.target.value)}>
        {column.options?.map(option => (
          <option key={optionValue(option)} value={optionValue(option)}>
            {optionLabel(option)}
          </option>
        ))}
        {value && !column.options?.some(option => optionValue(option) === value) && <option value={value}>{String(value)}</option>}
      </select>
    );
  } else if (column.type === 'textarea') {
    control = <textarea id={id} rows={3} value={value ?? ''} placeholder={column.placeholder} onChange={event => set(event.target.value)} />;
  } else if (column.type === 'color') {
    control = (
      <input
        id={id}
        type="text"
        value={value ?? ''}
        placeholder={column.placeholder || '#RRGGBB'}
        spellCheck={false}
        onChange={event => set(event.target.value)}
      />
    );
  } else {
    const number = column.type === 'number';
    control = (
      <input
        id={id}
        type={number ? 'number' : 'text'}
        value={value ?? ''}
        placeholder={column.placeholder}
        list={column.type === 'field' ? datalistId : undefined}
        onChange={event => set(number && column.numberAs !== 'string' && event.target.value !== '' ? Number(event.target.value) : event.target.value)}
      />
    );
  }
  return (
    <div className={`apb-list-cell${column.wide || column.type === 'textarea' ? ' apb-list-cell--wide' : ''}`}>
      <label htmlFor={id} className="apb-prop-field__label">
        {column.label}
      </label>
      {control}
      {column.hint && <p className="apb-prop-field__hint">{column.hint}</p>}
    </div>
  );
};
