/**
 * Where each sticky region of a page sits while it scrolls: each stops where the previous one ends, computed from measured heights in document order.
 * A 'page' region stacks every later region below it; a region scoped to a container id pushes down later regions of that container only.
 */

export type StickyEdge = 'top' | 'bottom';

export interface StickyEntry {
  id: string;
  edge: StickyEdge;
  /** 'page' or the id of the container the region belongs to. */
  scope: string;
  /** Measured height in px. */
  height: number;
  /** Extra gap in px before the region (configured per region). */
  offset: number;
}

export const PAGE_SCOPE = 'page';

const counts = (earlier: StickyEntry, entry: StickyEntry): boolean =>
  earlier.edge === entry.edge && (earlier.scope === PAGE_SCOPE || earlier.scope === entry.scope);

const size = (entry: StickyEntry): number =>
  Math.max(0, Number.isFinite(entry.height) ? entry.height : 0) + Math.max(0, Number.isFinite(entry.offset) ? entry.offset : 0);

/**
 * The `top` (edge 'top') or `bottom` (edge 'bottom') in px of every entry:
 * the sum of the regions before it that are still stuck when it is, plus its
 * own offset. Bottom regions stack from the end of the document upwards.
 */
export function stackStickyOffsets(entries: StickyEntry[]): Record<string, number> {
  const result: Record<string, number> = {};
  entries.forEach((entry, index) => {
    if (entry.edge !== 'top') return;
    const before = entries.slice(0, index).filter(earlier => counts(earlier, entry)).reduce((sum, earlier) => sum + size(earlier), 0);
    result[entry.id] = before + Math.max(0, entry.offset || 0);
  });
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry.edge !== 'bottom') continue;
    const after = entries.slice(index + 1).filter(later => counts(later, entry)).reduce((sum, later) => sum + size(later), 0);
    result[entry.id] = after + Math.max(0, entry.offset || 0);
  }
  return result;
}

/**
 * The height covered by stuck regions at the top edge for content of a
 * container: every page region plus the container's own regions. A section
 * scrolled to must start below that line, and the scroll-spy reads the section
 * under that line as the current one.
 */
export function stickyInset(entries: StickyEntry[], scope: string, edge: StickyEdge = 'top'): number {
  return entries
    .filter(entry => entry.edge === edge && (entry.scope === PAGE_SCOPE || entry.scope === scope))
    .reduce((sum, entry) => sum + size(entry), 0);
}
