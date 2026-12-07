/** A form field a module declares (account settings or workflow node settings). */
export interface SettingField {
  name: string;
  label: string;
  type: 'TEXT' | 'MULTILINE' | 'NUMBER' | 'BOOLEAN' | 'SELECT' | 'SECRET' | 'WORKSPACE';
  required: boolean;
  options: string[];
  defaultValue?: string | null;
  help?: string | null;
}

export type SettingValues = Record<string, string>;

const VARIABLE_REFERENCE = /^\$\{[A-Za-z0-9_.-]+\}$/;

/** Stored values over defaults; fields the form does not declare are dropped. */
export const initialValues = (fields: SettingField[], stored: Record<string, unknown> = {}): SettingValues => {
  const out: SettingValues = {};
  for (const field of fields) {
    const value = stored[field.name];
    out[field.name] = value === undefined || value === null ? field.defaultValue ?? '' : String(value);
  }
  return out;
};

/** The first problem of the form, as a field name and a reason; null when it may be saved. */
export const formProblem = (fields: SettingField[], values: SettingValues): { field: string; reason: 'required' | 'secret' | 'number' } | null => {
  for (const field of fields) {
    const value = (values[field.name] ?? '').trim();
    if (!value) {
      if (field.required && !field.defaultValue) return { field: field.name, reason: 'required' };
      continue;
    }
    if (field.type === 'SECRET' && !VARIABLE_REFERENCE.test(value)) return { field: field.name, reason: 'secret' };
    if (field.type === 'NUMBER' && !value.includes('${') && !/^-?\d+(\.\d+)?$/.test(value)) {
      return { field: field.name, reason: 'number' };
    }
  }
  return null;
};

/** Only filled values are sent; the server fills defaults and checks again. */
export const filledValues = (values: SettingValues): SettingValues =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]));

/** A select option written `value|label` as its stored value and shown label; a plain option is both. */
export const optionParts = (option: string): { value: string; label: string } => {
  const bar = option.indexOf('|');
  return bar < 0 ? { value: option, label: option } : { value: option.slice(0, bar), label: option.slice(bar + 1) };
};
