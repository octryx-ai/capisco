/** The declared-parameter contract is shared by generic job inputs and schema editing. */
export type ParameterType = 'string' | 'integer' | 'number' | 'boolean' | 'enum';
export interface ParameterDefinition {
  name: string; label: string; type: ParameterType; required: boolean;
  options?: string[] | null; defaultValue?: string | null; maxLength?: number;
}
export type ParameterIssue = 'required' | 'number' | 'integer' | 'boolean' | 'option' | 'length' | 'schema';
export const PARAMETER_TYPES: ParameterType[] = ['string', 'integer', 'number', 'boolean', 'enum'];
const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);
export function parameterValue(field: ParameterDefinition, raw: unknown): {value?: string | number | boolean; issue?: ParameterIssue} {
  const text = raw == null ? '' : String(raw).trim();
  if (text === '') return field.required ? {issue: 'required'} : {};
  if (field.type === 'boolean') return text === 'true' ? {value: true} : text === 'false' ? {value: false} : {issue: 'boolean'};
  if (field.type === 'enum') return field.options?.includes(text) ? {value: text} : {issue: 'option'};
  if (field.type === 'number' || field.type === 'integer') {
    // Decimal syntax only, never JS hex/binary coercion or non-finite values.
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return {issue: field.type};
    const number = Number(text);
    if (!Number.isFinite(number) || field.type === 'integer' && !Number.isSafeInteger(number)) return {issue: field.type};
    return {value: number};
  }
  return text.length > (field.maxLength ?? 200) ? {issue: 'length'} : {value: text};
}
export function parseParameters(raw: unknown): ParameterDefinition[] | null {
  try {
    if (typeof raw === 'string' && raw.length > 8000) return null;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed) || parsed.length > 30 || JSON.stringify(parsed).length > 8000) return null;
    const names = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item) || !NAME.test(item.name) || UNSAFE.has(item.name) || names.has(item.name)
        || item.label != null && (typeof item.label !== 'string' || item.label.length > 200) || !PARAMETER_TYPES.includes(item.type)
        || typeof item.required !== 'boolean' || item.maxLength != null && (!Number.isInteger(item.maxLength) || item.maxLength < 1 || item.maxLength > 2000)
        || item.defaultValue != null && (typeof item.defaultValue !== 'string' || item.defaultValue.length > 8000)) return null;
      names.add(item.name);
      if (item.type === 'enum' && (!Array.isArray(item.options) || !item.options.length || item.options.length > 50
        || item.options.some((option: unknown) => typeof option !== 'string' || !option.trim() || option !== option.trim() || option.length > 200)
        || new Set(item.options).size !== item.options.length)) return null;
      if (item.type === 'integer' && item.defaultValue && !/^[+-]?\d+$/.test(item.defaultValue.trim())) return null;
      if (item.defaultValue != null && item.defaultValue !== '' && parameterValue({...item, required: false}, item.defaultValue).issue) return null;
    }
    return parsed.map(item => ({name: item.name, label: item.label?.trim() || item.name, type: item.type, required: item.required,
      ...(item.type === 'enum' ? {options: [...item.options]} : {}), defaultValue: item.defaultValue ?? '', maxLength: item.maxLength ?? 200}));
  } catch { return null; }
}
export function initialParameterValues(schema: ParameterDefinition[]): Record<string, string> {
  return Object.fromEntries(schema.map(field => [field.name, field.defaultValue ?? '']));
}
export function validateParameterValues(schema: ParameterDefinition[], values: Record<string, string>) {
  const issues: Record<string, ParameterIssue> = Object.create(null);
  const data: Record<string, string | number | boolean> = Object.create(null);
  for (const field of schema) {
    const result = parameterValue(field, values[field.name]);
    if (result.issue) issues[field.name] = result.issue;
    else if (result.value !== undefined) data[field.name] = result.value;
  }
  const json = JSON.stringify(data);
  return {issues, json, valid: Object.keys(issues).length === 0 && json.length <= 8000};
}
