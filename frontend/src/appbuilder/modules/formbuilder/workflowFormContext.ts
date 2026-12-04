import type { BindingContext } from '../../utils/binding';
import type { FormSchema, FormFieldDefinition, FormFieldOption, FormSubmitAction } from './types';
import { validDisplayTimeZone } from '../../utils/dateFormat';

export type FormQuery = { data: any[]; loading: boolean; error: unknown; exists: boolean; truncated: boolean };
export type FormContext = { key: string; row: Record<string, unknown> | null; ready: boolean };
const name = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;
const scalar = (v: unknown) => (typeof v === 'string' && v.trim() !== '') || (typeof v === 'number' && Number.isFinite(v));

/** Complete identity and revision, including parameter membership. No first-row fallback. */
export function workflowFormContext(
  schema: FormSchema,
  query: FormQuery,
  params: Record<string, unknown>,
  selection?: BindingContext['selectionMeta']
): FormContext {
  if (!workflowFormSchemaValid(schema)) return { key: JSON.stringify([schema, null]), row: null, ready: false };
  if (!schema.context) return { key: JSON.stringify(schema), row: null, ready: true };
  const c = schema.context;
  const bad = (): FormContext => ({ key: JSON.stringify([schema, null]), row: null, ready: false });
  if (
    !name.test(c.queryName) ||
    !Array.isArray(c.keyFields) ||
    !c.keyFields.length ||
    c.keyFields.some(f => !name.test(f)) ||
    new Set(c.keyFields).size !== c.keyFields.length ||
    !name.test(c.revisionField) ||
    !c.matchParams ||
    typeof c.matchParams !== 'object' ||
    Array.isArray(c.matchParams) ||
    (!Object.keys(c.matchParams).length && !c.selection) ||
    !Number.isSafeInteger(c.minRevision ?? 0) ||
    (c.minRevision ?? 0) < 0 ||
    !query.exists ||
    query.loading ||
    query.error ||
    query.truncated ||
    !Array.isArray(query.data) ||
    query.data.length !== 1
  )
    return bad();
  const row = query.data[0];
  if (
    !row ||
    typeof row !== 'object' ||
    Array.isArray(row) ||
    c.keyFields.some(f => !scalar(row[f])) ||
    !Number.isSafeInteger(row[c.revisionField]) ||
    row[c.revisionField] < (c.minRevision ?? 0)
  )
    return bad();
  for (const [field, param] of Object.entries(c.matchParams)) {
    if (
      !name.test(field) ||
      typeof param !== 'string' ||
      !name.test(param) ||
      !scalar(params[param]) ||
      !scalar(row[field]) ||
      String(row[field]) !== String(params[param])
    )
      return bad();
  }
  if (c.selection) {
    const selected = c.selection;
    if (
      !selected.owner ||
      typeof selected.owner !== 'string' ||
      !selected.matchFields ||
      typeof selected.matchFields !== 'object' ||
      Array.isArray(selected.matchFields) ||
      !Object.keys(selected.matchFields).length ||
      !selection ||
      selection.rows.length !== 1 ||
      selection.owner !== selected.owner ||
      !selection.pageId ||
      selection.pageId !== selection.currentPageId
    )
      return bad();
    const item = selection.rows[0];
    for (const [source, field] of Object.entries(selected.matchFields))
      if (
        !name.test(source) ||
        typeof field !== 'string' ||
        !name.test(field) ||
        !item ||
        !scalar(item[field]) ||
        !scalar(row[source]) ||
        String(item[field]) !== String(row[source])
      )
        return bad();
  }
  // Also fence all bound fields: changing a context-derived payload invalidates the draft.
  const bound = schema.fields.filter(f => f.contextField).map(f => [f.id, row[f.contextField!]]);
  return {
    key: JSON.stringify([schema, c.keyFields.map(f => row[f]), row[c.revisionField], bound, c.selection ? [selection?.owner, selection?.pageId] : null]),
    row,
    ready: true
  };
}

export function initialFormValues(schema: FormSchema, row: Record<string, unknown> | null, legacyPrefill?: any) {
  const values: Record<string, unknown> = {};
  for (const field of schema.fields) {
    if (!field || field.generated) continue;
    if (field.contextField) values[field.id] = row?.[field.contextField];
    else if (!schema.context && legacyPrefill && legacyPrefill[field.id] !== undefined) values[field.id] = legacyPrefill[field.id];
    else if (field.defaultValue !== undefined) values[field.id] = field.defaultValue;
  }
  return values;
}

/** Configuration fails closed; context/command fields cannot be manually edited. */
export function workflowFormSchemaValid(schema: FormSchema): boolean {
  if (!Array.isArray(schema.fields) || !schema.fields.length || schema.fields.length > 80) return false;
  if (new Set(schema.fields.map(f => f?.id)).size !== schema.fields.length) return false;
  const types = [
    'hidden',
    'text',
    'textarea',
    'number',
    'date',
    'datetime',
    'select',
    'multiselect',
    'toggle',
    'slider',
    'rating',
    'tags',
    'signature',
    'autocomplete'
  ];
  return schema.fields.every(
    f =>
      f &&
      name.test(f.id) &&
      types.includes(f.type) &&
      (!f.contextField || (!!schema.context && name.test(f.contextField) && !f.generated)) &&
      (!f.generated || (f.generated === 'commandId' && f.type === 'hidden' && !f.contextField && f.defaultValue === undefined)) &&
      (!f.optionsContextField ||
        (!!schema.context && name.test(f.optionsContextField) && !f.optionsQuery && ['select', 'multiselect', 'autocomplete'].includes(f.type))) &&
      (!f.optionsQuery || (['select', 'multiselect', 'autocomplete'].includes(f.type) && name.test(f.optionsQuery))) &&
      (!f.optionsContextMatch ||
        (!!f.optionsQuery &&
          !!schema.context &&
          typeof f.optionsContextMatch === 'object' &&
          !Array.isArray(f.optionsContextMatch) &&
          Object.entries(f.optionsContextMatch).every(([a, b]) => name.test(a) && typeof b === 'string' && name.test(b)))) &&
      (!f.datetimeValue || (f.datetimeValue === 'iso-utc' && f.type === 'datetime')) &&
      (f.timeZone === undefined || (f.datetimeValue === 'iso-utc' && typeof f.timeZone === 'string' && validDisplayTimeZone(f.timeZone))) &&
      (f.maxLength === undefined || (Number.isSafeInteger(f.maxLength) && f.maxLength > 0 && f.maxLength <= 100000))
  );
}

/** Query-backed choices fail closed on stale scope, loading, truncation or duplicate values. */
export function workflowFormOptions(
  field: FormFieldDefinition,
  queries: Record<string, any>,
  row: Record<string, unknown> | null
): { ready: boolean; options: FormFieldOption[] } {
  if (!field.optionsQuery && !field.optionsContextField) return { ready: true, options: field.options || [] };
  const bad = { ready: false, options: [] };
  const query = field.optionsContextField ? { data: row?.[field.optionsContextField] } : queries[field.optionsQuery!];
  if (!query || query.loading || query.error || query.truncated || !Array.isArray(query.data) || query.data.length > 500) return bad;
  const valueField = field.optionsValueField || 'value',
    labelField = field.optionsLabelField || 'label';
  if (!name.test(valueField) || !name.test(labelField)) return bad;
  const options: FormFieldOption[] = [],
    seen = new Set<string>();
  for (const item of query.data) {
    if (!item || !scalar(item[valueField]) || typeof item[labelField] !== 'string' || !item[labelField].trim()) return bad;
    for (const [source, context] of Object.entries(field.optionsContextMatch || {}))
      if (!row || !name.test(source) || !name.test(context) || !scalar(row[context]) || !scalar(item[source]) || String(item[source]) !== String(row[context]))
        return bad;
    const value = String(item[valueField]);
    if (seen.has(value)) return bad;
    seen.add(value);
    options.push({ value, label: item[labelField] });
  }
  return { ready: true, options };
}

/** The usable submitActions of a schema (a label and a values object naming bindable fields); max 4. */
export function workflowFormSubmitActions(schema: FormSchema): FormSubmitAction[] {
  if (!Array.isArray(schema.submitActions)) return [];
  const bindable = new Set(schema.fields.filter(f => f && !f.contextField && !f.generated).map(f => f.id));
  return schema.submitActions
    .filter(
      a =>
        a &&
        typeof a.label === 'string' &&
        a.label.trim() !== '' &&
        !!a.values &&
        typeof a.values === 'object' &&
        !Array.isArray(a.values) &&
        Object.keys(a.values).every(k => bindable.has(k))
    )
    .slice(0, 4);
}
