import type { DatasetField, DatasetFields } from '../chartquery/types';
import type { BuilderState } from '../components/chartbuilder/state';
import { newKey } from '../components/chartbuilder/state';
import type { HeaderFilter, PageFiltersDef } from './model';
import { timeBindingOf } from './model';

/**
 * A new tile follows the page once its dataset is known: the editor links it to the header time range (with a time
 * field), each header filter with a matching field and the live update, but only where the tile has not set its own.
 * Fields match by name ("tenant" finds tenant, tenant_id, tenantid) and personal fields never match.
 */

const TENANT_FIELDS = ['tenant_id', 'tenant', 'tenantid'];

const comparable = (field: DatasetField): boolean => !field.personal && field.usage.filterOps.includes('=');

export const matchingField = (filter: HeaderFilter, fields: DatasetFields): DatasetField | undefined => {
  const name = filter.name.toLowerCase();
  const wanted = [name, `${name}_id`, `${name}id`, ...(filter.optionsSource === 'tenants' ? TENANT_FIELDS : [])];
  for (const w of wanted) {
    const field = fields.fields.find(f => f.name.toLowerCase() === w && f.type !== 'time');
    if (field && comparable(field)) return field;
  }
  return undefined;
};

const timeColumn = (fields: DatasetFields): string | undefined | null => {
  if (fields.defaultTimeColumn) return undefined; // the server's standard time field
  const first = fields.fields.find(f => f.type === 'time' && !f.personal);
  return first ? first.name : null;
};

export const followPage = (state: BuilderState, fields: DatasetFields | null, def: PageFiltersDef | null): BuilderState => {
  if (!def || !fields) return state;
  let next = state;
  if (def.time && !next.time?.bind && !next.time?.range) {
    const column = timeColumn(fields);
    if (column !== null) next = { ...next, time: { ...(next.time || {}), bind: timeBindingOf(def.time), ...(column ? { column } : {}) } };
  }
  const bound = new Set(next.filters.map(f => f.bind).filter(Boolean));
  const added = (def.filters || []).flatMap(filter => {
    if (bound.has(filter.name)) return [];
    const field = matchingField(filter, fields);
    if (!field || next.filters.some(f => f.column === field.name)) return [];
    return [{ key: newKey('f'), column: field.name, op: '=' as const, bind: filter.name }];
  });
  if (added.length) next = { ...next, filters: [...next.filters, ...added] };
  if (def.live && !next.interaction.refreshFrom && !next.interaction.refreshIntervalMs) {
    next = { ...next, interaction: { ...next.interaction, refreshFrom: def.live.name } };
  }
  return next;
};
