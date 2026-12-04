import { findMappingItem } from '../services/mappingListCache';
import type { MappingItemDto } from '../services/MappingListService';
import { contrastRatio, textOnBackground, toRgb } from './contrast';
export type ReferenceItem = Omit<MappingItemDto, 'customStyle'> & { customStyle?: string | Record<string, string> };
export interface ReferenceOptions {
  referencePresentation?: 'compact' | 'plain';
  referenceLabel?: 'display' | 'text' | 'source';
  referenceLookup?: 'source' | 'source-or-label';
  mappingPrecedence?: 'reference' | 'local';
}
export function referenceItem(items: ReferenceItem[], value: unknown, lookup?: ReferenceOptions['referenceLookup']) {
  const hit = findMappingItem(items as MappingItemDto[], value);
  if (hit || lookup !== 'source-or-label' || value == null) return hit as ReferenceItem | undefined;
  const raw = String(value).trim();
  const exact = items.filter(i => i.displayValue === raw || i.textValue === raw);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const loose = items.filter(i => [i.displayValue, i.textValue].some(v => v?.toLowerCase() === raw.toLowerCase()));
  return loose.length === 1 ? loose[0] : undefined;
}
export function referenceLabel(value: unknown, item?: ReferenceItem, mode?: ReferenceOptions['referenceLabel']) {
  if (value == null || String(value) === '') return '—';
  if (mode === 'source' || !item) return String(value);
  return String(mode === 'text' ? item.textValue || item.displayValue || value : item.displayValue || value);
}
export function mixReferenceColor(tone: string | undefined, surface: string, weight: number) {
  const a = toRgb(tone),
    b = toRgb(surface);
  if (!a || !b) return surface;
  return (
    '#' +
    a
      .map((c, i) =>
        Math.round(c * weight + b[i] * (1 - weight))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
export function readableReferenceColor(color: string | undefined, surface: string, minimum = 4.5) {
  if ((contrastRatio(color, surface) || 0) >= minimum) return color!;
  const fallback = textOnBackground(surface) || '#16181d';
  if (toRgb(color))
    for (let n = 1; n <= 10; n++) {
      const adjusted = mixReferenceColor(color, fallback, 1 - n / 10);
      if ((contrastRatio(adjusted, surface) || 0) >= minimum) return adjusted;
    }
  return fallback;
}
