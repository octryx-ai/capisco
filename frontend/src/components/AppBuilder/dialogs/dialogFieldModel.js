// Field model of a form ("dialog"): stored as JSON, edited as a list of field objects.

export const FIELD_TYPES = ['text', 'number', 'password', 'select', 'checkbox', 'display'];

export const emptyField = (column) => ({
  name: '',
  label: '',
  type: 'text',
  value: '',
  options: [],
  default: '',
  column: column || 1,
  copyable: false,
  mandatory: false
});

/** The settings this form maintains itself. Everything else belongs to the field. */
const MAINTAINED_FIELDS = new Set([
  'name', 'label', 'type', 'column', 'options', 'value', 'default', 'copyable', 'mandatory'
]);

/**
 * Assemble a field for saving: empty settings are left out, unknown ones (e.g. a mappingList binding) travel along unchanged.
 * The field is never rebuilt from a fixed key list, so such bindings survive every save.
 */
export const fieldToSave = (f) => {
  const field = { name: f.name, label: f.label, type: f.type, column: Number(f.column) || 1 };
  if (f.type === 'select') field.options = f.options || [];
  if (f.type === 'display') field.value = f.value || '';
  if (f.default) field.default = f.default;
  if (f.copyable) field.copyable = true;
  if (f.mandatory) field.mandatory = true;
  Object.keys(f).forEach((entryKey) => {
    if (!MAINTAINED_FIELDS.has(entryKey)) field[entryKey] = f[entryKey];
  });
  return field;
};

/** Select options as editable text: one per line, "value = label". */
export const optionsToText = (options) => (options || [])
  .map((o) => (o.label ? `${o.value} = ${o.label}` : o.value)).join('\n');

export const parseOptionsText = (text) => text.split('\n').map((z) => z.trim()).filter(Boolean).map((z) => {
  const p = z.split('=');
  return p.length > 1
    ? { value: p[0].trim(), label: p.slice(1).join('=').trim() }
    : { value: z };
});

export const fieldColumn = (f) => Number(f.column) || 1;

/** Number of stored fields for the list; '?' when the JSON is damaged. */
export const storedFieldCount = (d) => {
  try { return d.fieldsJson ? JSON.parse(d.fieldsJson).length : 0; } catch (e) { return '?'; }
};
