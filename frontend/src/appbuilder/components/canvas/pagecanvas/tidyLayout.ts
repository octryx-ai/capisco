import type { Container, ContainerComponent } from '../../../types';
import { snapSizeOf } from '../../../utils/containerDefaults';
import type { ComponentChange } from './componentChanges';

const DEFAULT_COMPONENT_WIDTH = 300;
const DEFAULT_COMPONENT_HEIGHT = 200;

type TileRect = { component: ContainerComponent; x: number; y: number; width: number; height: number };

const toRect = (component: ContainerComponent): TileRect => {
  const x = typeof component.gridX === 'number' ? component.gridX : 0;
  const y = typeof component.gridY === 'number' ? component.gridY : 0;
  const width = typeof component.gridWidth === 'number' ? component.gridWidth : DEFAULT_COMPONENT_WIDTH;
  const height = typeof component.gridHeight === 'number' ? component.gridHeight : DEFAULT_COMPONENT_HEIGHT;
  return { component, x, y, width, height };
};

/** Packs the rects (in reading order) into rows no wider than the current layout. */
const packIntoRows = (rects: TileRect[], containerWidth: number, gap: number) => {
  const rows: { items: TileRect[]; width: number; height: number }[] = [];
  let currentRow: TileRect[] = [];
  let currentWidth = 0;
  let currentHeight = 0;

  const flushRow = () => {
    if (currentRow.length > 0) {
      rows.push({ items: currentRow, width: currentWidth, height: currentHeight });
      currentRow = [];
      currentWidth = 0;
      currentHeight = 0;
    }
  };

  rects.forEach(rect => {
    if (currentRow.length === 0) {
      currentRow = [rect];
      currentWidth = rect.width;
      currentHeight = rect.height;
      return;
    }

    const projectedWidth = currentWidth + gap + rect.width;
    if (projectedWidth <= containerWidth + gap / 2) {
      currentRow.push(rect);
      currentWidth = projectedWidth;
      currentHeight = Math.max(currentHeight, rect.height);
    } else {
      flushRow();
      currentRow = [rect];
      currentWidth = rect.width;
      currentHeight = rect.height;
    }
  });

  flushRow();
  return rows;
};

/** "Tidy layout": repositions an absolute grid's tiles into snapped, evenly spaced rows. */
export const computeTidyLayoutChanges = (container: Container): ComponentChange[] => {
  const components = container.components;
  if (!components || components.length === 0) {
    return [];
  }

  const snap = snapSizeOf(container);
  const gap = snap;
  const snapValue = (value: number) => Math.round(value / snap) * snap;

  const rects = components.map(toRect).sort((a, b) => {
    if (a.y === b.y) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  const containerWidth = rects.reduce((max, rect) => Math.max(max, rect.x + rect.width), 0);
  const rows = packIntoRows(rects, containerWidth, gap);

  let cursorY = 0;
  const changes: ComponentChange[] = [];

  rows.forEach(row => {
    let cursorX = 0;
    row.items.forEach(rect => {
      const newX = Math.max(0, Math.min(snapValue(cursorX), containerWidth - rect.width));
      const newY = Math.max(0, snapValue(cursorY));
      changes.push({
        componentId: rect.component.id,
        containerId: container.id,
        updates: { gridX: newX, gridY: newY },
      });
      cursorX = newX + rect.width + gap;
    });
    cursorY = snapValue(cursorY + row.height + gap);
  });

  return changes;
};
