import type { Layout as RGLLayout } from 'react-grid-layout';
import type { DockingHighlight, PixelRect } from './absoluteGridTypes';

export type RectInfo = { item: RGLLayout; rect: PixelRect };

/**
 * Docks each rect (in place) to the container edges and to neighbouring rects within the threshold.
 * Returns highlights for the edges and neighbours that were docked to.
 */
export const dockRects = (
  rectInfo: RectInfo[],
  threshold: number,
  containerWidth: number,
  snapTo: (value: number) => number
): DockingHighlight[] => {
  const neighborHighlights: DockingHighlight[] = [];
  const neighborHighlightKeys = new Set<string>();

  // The label only names the docking edge for diagnostics; it is never printed, so it stays out of i18n.
  const recordNeighbor = (id: string, rect: PixelRect, label?: string) => {
    const key = `neighbor-${id}`;
    if (neighborHighlightKeys.has(key)) {
      return;
    }
    neighborHighlightKeys.add(key);
    neighborHighlights.push({ key, rect: { ...rect }, label: label ?? id });
  };

  const applyDocking = (currentIndex: number) => {
    const current = rectInfo[currentIndex];
    const { rect } = current;
    const left = rect.gridX;
    const right = rect.gridX + rect.gridWidth;
    const top = rect.gridY;
    const bottom = rect.gridY + rect.gridHeight;

    // Dock to container edges
    if (Math.abs(left) <= threshold) {
      rect.gridX = snapTo(0);
      recordNeighbor(current.item.i, rect, `${current.item.i} → left edge`);
    }
    if (Math.abs(right - containerWidth) <= threshold) {
      rect.gridX = snapTo(containerWidth - rect.gridWidth);
      recordNeighbor(current.item.i, rect, `${current.item.i} → right edge`);
    }
    if (Math.abs(top) <= threshold) {
      rect.gridY = snapTo(0);
      recordNeighbor(current.item.i, rect, `${current.item.i} → top edge`);
    }

    // Dock to other components
    rectInfo.forEach((other, index) => {
      if (index === currentIndex) {
        return;
      }
      const otherLeft = other.rect.gridX;
      const otherRight = other.rect.gridX + other.rect.gridWidth;
      const otherTop = other.rect.gridY;
      const otherBottom = other.rect.gridY + other.rect.gridHeight;

      if (Math.abs(left - otherLeft) <= threshold) {
        rect.gridX = snapTo(otherLeft);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(left - otherRight) <= threshold) {
        rect.gridX = snapTo(otherRight);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(right - otherLeft) <= threshold) {
        rect.gridX = snapTo(otherLeft - rect.gridWidth);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(right - otherRight) <= threshold) {
        rect.gridX = snapTo(otherRight - rect.gridWidth);
        recordNeighbor(other.item.i, other.rect);
      }

      if (Math.abs(top - otherTop) <= threshold) {
        rect.gridY = snapTo(otherTop);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(top - otherBottom) <= threshold) {
        rect.gridY = snapTo(otherBottom);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(bottom - otherTop) <= threshold) {
        rect.gridY = snapTo(otherTop - rect.gridHeight);
        recordNeighbor(other.item.i, other.rect);
      } else if (Math.abs(bottom - otherBottom) <= threshold) {
        rect.gridY = snapTo(otherBottom - rect.gridHeight);
        recordNeighbor(other.item.i, other.rect);
      }
    });

    // Clamp within container bounds
    rect.gridX = Math.max(0, Math.min(rect.gridX, containerWidth - rect.gridWidth));
    rect.gridY = Math.max(0, rect.gridY);
  };

  for (let i = 0; i < rectInfo.length; i++) {
    applyDocking(i);
  }

  return neighborHighlights;
};
