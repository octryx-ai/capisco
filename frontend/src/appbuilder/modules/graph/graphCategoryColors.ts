import type { MappingItemDto } from '../../services/MappingListService';
import { findMappingItem } from '../../services/mappingListCache';

/**
 * Edge colours with the node colours of the same category added: an edge value that is also a node type (say a
 * category drawn as a node and as the colour of its links) takes the node's colour unless edgeColors or the edge
 * mapping list colour it themselves.
 */
export const edgeColorsWithCategories = (
  edgeColors: Record<string, string>,
  edgeItems: MappingItemDto[],
  categories: string[],
  categoryColor: (category: string) => string
): Record<string, string> => {
  const merged: Record<string, string> = {};
  const listed = edgeItems.filter(i => i.isActive !== false);
  categories.forEach(category => {
    const key = category.trim().toLowerCase();
    if (!key || edgeColors[key] || findMappingItem(listed, category)) return;
    merged[key] = categoryColor(category);
  });
  return { ...merged, ...edgeColors };
};

/** The node type an edge value inherits its colour from (same name, same colour); null when it has its own. */
export const inheritedTypeOf = (
  value: string,
  types: string[],
  color: string | undefined,
  typeColor: (type: string) => string
): string | null => {
  const key = value.trim().toLowerCase();
  const type = types.find(g => g.trim().toLowerCase() === key);
  return type && color !== undefined && color === typeColor(type) ? type : null;
};
