import type { DockingHighlight, PixelRect } from './absoluteGridTypes';

type LayoutRects = { items: Array<{ id: string; rect: PixelRect }>; map: Map<string, PixelRect> };

/** Highlights every tile that aligns with or touches a selected tile within the threshold. */
export const computeSelectionHighlights = (
  selectedIds: string[],
  layoutRects: LayoutRects,
  threshold: number
): DockingHighlight[] => {
  const highlights: DockingHighlight[] = [];
  const seen = new Set<string>();

  selectedIds.forEach(selectedId => {
    const selectedRect = layoutRects.map.get(selectedId);
    if (!selectedRect) {
      return;
    }

    layoutRects.items.forEach(({ id, rect }) => {
      if (id === selectedId) {
        return;
      }

      const alignsHorizontally = Math.abs(rect.gridX - selectedRect.gridX) <= threshold ||
        Math.abs((rect.gridX + rect.gridWidth) - (selectedRect.gridX + selectedRect.gridWidth)) <= threshold;

      const alignsVertically = Math.abs(rect.gridY - selectedRect.gridY) <= threshold ||
        Math.abs((rect.gridY + rect.gridHeight) - (selectedRect.gridY + selectedRect.gridHeight)) <= threshold;

      const adjacentHorizontally = Math.abs(rect.gridX - (selectedRect.gridX + selectedRect.gridWidth)) <= threshold ||
        Math.abs((rect.gridX + rect.gridWidth) - selectedRect.gridX) <= threshold;

      const adjacentVertically = Math.abs(rect.gridY - (selectedRect.gridY + selectedRect.gridHeight)) <= threshold ||
        Math.abs((rect.gridY + rect.gridHeight) - selectedRect.gridY) <= threshold;

      if (alignsHorizontally || alignsVertically || adjacentHorizontally || adjacentVertically) {
        const key = `selection-${id}`;
        if (!seen.has(key)) {
          seen.add(key);
          highlights.push({ key, rect });
        }
      }
    });
  });

  return highlights;
};
