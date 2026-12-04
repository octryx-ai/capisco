import type { MappingItemDto } from '../../services/MappingListService';
export interface CountryShape {
  id: string;
  name: string;
  aliases: string[];
  path: string;
  bounds: number[];
  focusBounds?: number[];
}
export interface CountryRole {
  label: string;
  field: string;
  color?: string;
  source?: string;
}
/** Localize only a resolved ISO country, never arbitrary source text. */
export function countryName(shape: CountryShape, language: string): string {
  const iso = shape.aliases.find(code => /^[A-Z]{2}$/.test(code));
  if (!iso) return shape.name;
  try {
    return new Intl.DisplayNames([language || 'en'], { type: 'region' }).of(iso) || shape.name;
  } catch {
    return shape.name;
  }
}
export const canonicalCode = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const code = String(value).trim().toUpperCase();
  return /^\d+$/.test(code) ? code.replace(/^0+/, '') || '0' : code;
};
export function parseRoles(raw: unknown): CountryRole[] {
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(list) || list.length > 8) throw new Error('Configure up to eight country roles.');
  return list.map(r => {
    if (!r || typeof r.field !== 'string' || !r.field.trim()) throw new Error('Each country role needs a field.');
    return {
      source: r.source ? String(r.source) : undefined,
      field: r.field,
      label: String(r.label || r.field),
      color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : undefined
    };
  });
}
export function resolveCountry(value: unknown, shapes: CountryShape[], reference?: MappingItemDto[]) {
  const code = canonicalCode(value);
  if (!code || ['0', 'N/A', 'UNKNOWN', 'NULL'].includes(code)) return null;
  const alias = (items: unknown[]) => items.map(canonicalCode);
  if (reference) {
    const item = reference.find(r => r.isActive !== false && alias([r.sourceValue, ...(r.sourceValues || [])]).includes(code));
    if (!item || canonicalCode(item.sourceValue) === '0') return null;
    const keys = alias([item.sourceValue, ...(item.sourceValues || [])]);
    const shape = shapes.find(s => s.aliases.some(a => keys.includes(canonicalCode(a))));
    return { name: shape?.name || item.displayValue, shape, code };
  }
  const shape = shapes.find(s => s.aliases.some(a => canonicalCode(a) === code));
  return shape ? { name: shape.name, shape, code } : null;
}
