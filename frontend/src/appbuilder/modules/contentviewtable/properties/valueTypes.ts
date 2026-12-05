import type { ValueType } from '../types';
import type { TFunc } from '../../../../utils/translateFunction';


/** The value types a variable can have, in the order the pickers offer them. */
export const VALUE_TYPES: Array<{ value: ValueType; key: string; fallback: string }> = [
  { value: 'text', key: 'text', fallback: 'Text' },
  { value: 'number', key: 'number', fallback: 'Number' },
  { value: 'date', key: 'date', fallback: 'Date' },
  { value: 'datetime', key: 'dateTime', fallback: 'Date & Time' },
  { value: 'timestamp', key: 'timestamp', fallback: 'Timestamp' },
  { value: 'boolean', key: 'boolean', fallback: 'Boolean' },
  { value: 'link', key: 'link', fallback: 'Link' },
  { value: 'email', key: 'email', fallback: 'Email' },
  { value: 'phone', key: 'phone', fallback: 'Phone' },
  { value: 'image', key: 'image', fallback: 'Image' },
  { value: 'badge', key: 'badge', fallback: 'Badge' },
  { value: 'progress', key: 'progress', fallback: 'Progress' },
  { value: 'flag', key: 'flag', fallback: 'Flag' },
  { value: 'custom', key: 'custom', fallback: 'Custom' },
  { value: 'stringlist', key: 'stringList', fallback: 'String list' }
];

/** Translated value types for a select. */
export const valueTypeOptions = (t: TFunc) =>
  VALUE_TYPES.map(type => ({ value: type.value, label: t(`props.contentViewTable.${type.key}`, { defaultValue: type.fallback }) }));

/** The human name of a value type (unknown types show as stored). */
export const valueTypeLabel = (value: string | undefined, t: TFunc) => {
  const type = VALUE_TYPES.find(entry => entry.value === value);
  return type ? t(`props.contentViewTable.${type.key}`, { defaultValue: type.fallback }) : String(value || '');
};

/** A sensible value type from a column name; keeps the current type when the name gives no hint. */
export const detectValueTypeFromVariable = (variable: string, currentType: ValueType): ValueType => {
  const name = variable.toLowerCase();
  if (name.includes('date') || name.includes('time')) return 'datetime';
  if (name.includes('timestamp') || name.includes('unixtime')) return 'timestamp';
  if (['amount', 'price', 'total', 'qty'].some(part => name.includes(part))) return 'number';
  if (name.includes('email')) return 'email';
  if (name.includes('phone')) return 'phone';
  if (name.includes('url') || name.includes('link')) return 'link';
  if (['status', 'type', 'category'].some(part => name.includes(part))) return 'badge';
  if (name.includes('progress') || name.includes('percent')) return 'progress';
  if (name.includes('country')) return 'flag';
  if (name.includes('image') || name.includes('photo')) return 'image';
  if (name.includes('list') || name.includes('reasons') || name.includes('notes')) return 'stringlist';
  return currentType;
};

/** Font-size choices shared by the table and the row formatting. */
export const FONT_SIZES: Array<{ value: string; key: string; fallback: string }> = [
  { value: '10px', key: 'verySmallPx', fallback: 'Very Small (10px)' },
  { value: '12px', key: 'smallPx', fallback: 'Small (12px)' },
  { value: '14px', key: 'mediumPx', fallback: 'Medium (14px)' },
  { value: '16px', key: 'largePx', fallback: 'Large (16px)' },
  { value: '18px', key: 'xLargePx', fallback: 'X-Large (18px)' }
];
