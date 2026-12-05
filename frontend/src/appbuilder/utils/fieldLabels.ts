import type { TFunc } from '../../utils/translateFunction';

/**
 * Readable labels for technical field names via the translation "field.<name>", which the backend registers and
 * machine-translates; until a label exists the name is prettified ("Order created at").
 */
const FIELD = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;

const readable = (field: string): string => {
  const words = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The label of a field without a configured title. */
export const fieldLabel = (field: string | undefined | null, t?: TFunc): string => {
  if (!field) return '';
  if (!FIELD.test(field)) return field;
  const label = t ? t(`field.${field}`, { keySeparator: false, defaultValue: '' }) : '';
  return label || readable(field);
};
