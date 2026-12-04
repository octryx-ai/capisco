import type { MappingItemDto } from '../../services/MappingListService';
import { findMappingItem } from '../../services/mappingListCache';
/** Stable fallback for evidence graphs; a filtered-out type cannot renumber others. */
export function graphGroupSlot(group: string, slots: number): number {
  let hash=2166136261;
  for (const char of group) hash=Math.imul(hash ^ char.codePointAt(0)!,16777619);
  return (hash>>>0) % Math.max(1,slots);
}
export function graphGroupReference(group: string, items: MappingItemDto[]) {
  const item=findMappingItem(items.filter(i=>i.isActive!==false),group);
  const color=item?.iconColor || item?.backgroundColor;
  return {label:item ? item.textValue || item.displayValue || group : group,
    controlled:!!item,color:color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined};
}
