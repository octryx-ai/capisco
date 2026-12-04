import { ValueMapping } from './types';

/**
 * Cell templates ("displayFormat") and multi-value cells ("multiValueSeparator"). The placeholders match
 * the fields mapping_items actually carries (source_value, display_value, text_value + the multiple source
 * values from mapping_item_source_values).
 */
export interface DisplayFormatContext {
  /** Raw value from the data. */
  sourceValue: string;
  /** Resolved value from the mapping list (mapping_items.display_value). */
  displayValue: string;
  /** Long text from the mapping list (mapping_items.text_value). */
  textValue: string;
  /** All source values of the match (mapping_item_source_values), comma-separated. */
  sourceValues: string;
}

export const DISPLAY_FORMAT_PLACEHOLDERS: Array<{ key: keyof DisplayFormatContext; hint: string }> = [
  { key: 'sourceValue', hint: 'raw value from the data' },
  { key: 'displayValue', hint: 'resolved value from the mapping list' },
  { key: 'textValue', hint: 'long text from the mapping list' },
  { key: 'sourceValues', hint: 'all source values of the matched entry' }
];

const PLACEHOLDER_PATTERN = /\$\{([a-zA-Z0-9_]+)\}/g;

/**
 * Substitutes ${...} placeholders. Unknown placeholders are left unchanged so
 * that a typo becomes visible instead of disappearing silently.
 */
export const applyDisplayFormat = (template: string, context: DisplayFormatContext): string =>
  String(template).replace(PLACEHOLDER_PATTERN, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(context, key)) {
      const value = (context as any)[key];
      return value === undefined || value === null ? '' : String(value);
    }
    return match;
  });

/**
 * Builds the placeholder context from the raw value + (optionally) the mapping
 * that matched. Without a match displayValue/textValue hold the raw value - so
 * a template stays usable for columns without a mapping list.
 */
export const buildDisplayFormatContext = (
  rawValue: any,
  mapping?: ValueMapping
): DisplayFormatContext => {
  const sourceValue = rawValue === undefined || rawValue === null ? '' : String(rawValue);
  const displayValue = mapping?.displayValue != null && mapping.displayValue !== ''
    ? String(mapping.displayValue)
    : sourceValue;
  const textValue = mapping?.textValue != null && mapping.textValue !== ''
    ? String(mapping.textValue)
    : displayValue;
  const sourceValues = Array.isArray(mapping?.sourceValues) && mapping!.sourceValues!.length
    ? mapping!.sourceValues!.map(String).join(', ')
    : (mapping?.sourceValue != null && mapping.sourceValue !== '' ? String(mapping.sourceValue) : sourceValue);

  return { sourceValue, displayValue, textValue, sourceValues };
};

/** Splits a multi-value cell. An empty/missing separator -> one entry. */
export const splitMultiValue = (value: any, separator?: string): string[] => {
  const raw = value === undefined || value === null ? '' : String(value);
  if (!separator) return [raw];

  const parts = raw
    .split(separator)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return parts.length > 0 ? parts : [raw];
};
