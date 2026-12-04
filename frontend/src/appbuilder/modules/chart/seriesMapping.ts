import { MappingItemDto } from '../../services/MappingListService';
import { findMappingItem } from '../../services/mappingListCache';

/** Code -> label and colour for a chart. Why this exists: a query that counts codes returns codes. */
export interface SeriesMapping {
  /** Label for a raw value; unknown = the raw value itself. */
  label: (rawValue: string) => string;
  /** Colour for a raw value; unknown or no maintained colour = undefined. */
  color: (rawValue: string) => string | undefined;
}

/**
 * Which field of an item carries the label: displayValue. This is a decision, not a reading, and it is this
 * one: in our model displayValue is the display field and textValue is the long text belonging to it (that
 * is what the grid's template help says, and that is how the grid, the list tile, the action bar and the
 * filter dialog all use it).
 */
const labelOf = (item: MappingItemDto, rawValue: string): string => {
  const text = item.displayValue;
  return text !== undefined && text !== null && String(text).trim() !== ''
    ? String(text)
    : rawValue;
};

/**
 * Which field carries the colour - in this order. Historically an entry had ONE colour, and the same one
 * coloured both the icon and the chart area (color: list: name: ..., mapping: Code2).
 */
const colorOf = (item: MappingItemDto): string | undefined => {
  const candidates = [item.backgroundColor, item.iconColor, item.textColor];
  const maintained = candidates.find(c => typeof c === 'string' && c.trim() !== '');
  return maintained ? maintained.trim() : undefined;
};

/**
 * Builds the resolution for the items of a mapping list. Returns null without items - the caller reads that
 * as "no mapping involved" and keeps its previous behaviour.
 */
export const buildSeriesMapping = (items: MappingItemDto[] | undefined): SeriesMapping | null => {
  if (!items || items.length === 0) return null;
  // Look up once per raw value and keep the answer: a single bar asks several
  // times (label, colour, legend, table twin).
  const remembered = new Map<string, MappingItemDto | undefined>();
  const itemFor = (rawValue: string): MappingItemDto | undefined => {
    if (!remembered.has(rawValue)) remembered.set(rawValue, findMappingItem(items, rawValue));
    return remembered.get(rawValue);
  };
  return {
    label: (rawValue) => {
      const item = itemFor(rawValue);
      return item ? labelOf(item, rawValue) : rawValue;
    },
    color: (rawValue) => {
      const item = itemFor(rawValue);
      return item ? colorOf(item) : undefined;
    }
  };
};
