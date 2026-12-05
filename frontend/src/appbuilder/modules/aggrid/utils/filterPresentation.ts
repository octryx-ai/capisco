import { inheritFormat, type FormatProfiles } from '../../../utils/formatProfiles';
import { resolveI18n } from '../../../utils/textResolve';
import type { TFunc } from '../../../../utils/translateFunction';
import type { ColumnConfig } from '../shared/types';

/** Resolve live shared presentation for choices without persisting inherited values. */
export function filterColumnConfigs(columns: Record<string, ColumnConfig>, profiles: FormatProfiles) {
  return Object.fromEntries(Object.entries(columns).map(([field, local]) => [field, inheritFormat(local, profiles)]));
}

/** Filter controls need plain translated labels, never badge HTML or icon markup. */
export function referenceFilterLabel(item: { sourceValue?: unknown; textValue?: string; displayValue?: string }, t: TFunc): string {
  return resolveI18n(String(item.textValue || item.displayValue || (item.sourceValue ?? '')), t);
}

/** Numeric measures keep range operators; categorical codes may use reference choices. */
export function usesReferenceChoices(config: Partial<ColumnConfig>, type: string): boolean {
  if (!config.mappingListId) return false;
  if (config.filterInput === 'reference') return true;
  if (config.filterInput === 'value') return false;
  if (type !== 'number') return !['date','datetime','timestamp'].includes(type);
  return config.format === 'text' || ['mapping','flag','tenant'].includes(config.useCustomRenderer || '');
}
