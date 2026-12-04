import { ChoiceItem, FieldItem, Props, isOnValue } from './fieldSpec';

const shown = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== '';

/**
 * One-line summary of a collapsed spec card from its set values (text as typed, choices and active toggles by label).
 * `keys` picks and orders the parts, otherwise the first `max` set fields are used; hidden fields never appear.
 */
export function specSummary(items: FieldItem[], props: Props, options: { keys?: string[]; max?: number; separator?: string } = {}): string {
  const { keys, max = 3, separator = ' · ' } = options;
  // Visible items only: a hidden row or group hides everything inside it.
  const visibleItems = (list: FieldItem[]): FieldItem[] => list.filter(item => !item.when || item.when(props))
    .flatMap(item => item.kind === 'row' || item.kind === 'group' ? visibleItems(item.items) : [item]);
  const all = visibleItems(items);
  const byKey = new Map(all.flatMap(item => 'key' in item ? [[item.key, item] as const] : []));
  const ordered = keys ? keys.map(key => byKey.get(key)).filter(Boolean) as FieldItem[] : all;
  const parts: string[] = [];
  for (const item of ordered) {
    if (!('key' in item)) continue;
    const value = props[item.key];
    if (item.kind === 'toggle') {
      if (isOnValue(item, value)) parts.push(item.label);
    } else if (item.kind === 'select' || item.kind === 'segmented') {
      const choice = item as ChoiceItem;
      const current = shown(value) ? String(value) : choice.fallback;
      if (keys && current !== undefined) parts.push(choice.options.find(option => option.value === current)?.label || String(current));
      else if (shown(value)) parts.push(choice.options.find(option => option.value === String(value))?.label || String(value));
    } else if (item.kind !== 'color' && shown(value)) {
      parts.push(String(value));
    }
    if (parts.length >= (keys ? keys.length : max)) break;
  }
  return parts.join(separator);
}
