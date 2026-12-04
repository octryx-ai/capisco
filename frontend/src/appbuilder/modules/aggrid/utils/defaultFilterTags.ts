import type { ColumnConfig, FilterTag } from '../shared/types';
import { resolveFilterDefault } from '../../../utils/filterDefaults';
import { resolveColumnDisplayName } from '../shared/gridColumnDefinitions';

/** The initial load and restoring Default must resolve exactly the same editable values. */
export function defaultFilterTags(templates: any[], defaults: any[], columns: Record<string, ColumnConfig>): FilterTag[] {
  const tags = new Map<string, FilterTag>();
  for (const entry of [...templates, ...defaults]) {
    if (!entry?.column || entry.enabled === false) continue;
    let value = entry.value;
    if (entry.operator === 'between' && entry.valueTo != null && entry.valueTo !== '' && value != null && value !== '') {
      value = { from: value, to: entry.valueTo };
    } else if (typeof value === 'string') value = resolveFilterDefault(value);
    if (value == null && typeof entry.expression === 'string' && entry.expression.trim()) {
      value = { type: 'sql_expression', expression: entry.expression };
    }
    // A field template without a value is not an active condition.
    if (value == null || (typeof value === 'string' && value.trim() === '')) continue;
    const display = resolveColumnDisplayName(entry.column, templates, columns);
    tags.set(entry.column, {
      column: entry.column, columnDisplayName: display, value,
      operator: entry.operator || 'equals',
      type: entry.type || columns[entry.column]?.format || columns[entry.column]?.dataType || 'string',
      filterType: entry.operator === 'between' ? 'inRange' : 'equals',
      source: 'system', active: true, label: entry.label || display
    });
  }
  return [...tags.values()];
}
