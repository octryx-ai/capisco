import type { Container, ContainerComponent } from '../types';
import type { ComponentUpdate, SelectedComponentEntry } from './selectedComponents';

export type AlignmentMode = 'left' | 'right' | 'top' | 'bottom' | 'horizontal-distribute' | 'vertical-distribute';

const DEFAULT_COMPONENT_WIDTH = 300;
const DEFAULT_COMPONENT_HEIGHT = 200;

interface Rect {
  component: ContainerComponent;
  x: number;
  y: number;
  width: number;
  height: number;
}

const intOrDefault = (value: unknown, fallback: number) => {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
};

const groupByContainer = (containers: Container[], selected: SelectedComponentEntry[]) => {
  const groupMap = new Map<string, { container: Container; components: ContainerComponent[] }>();
  selected.forEach(selection => {
    const container = containers.find(c => c.id === selection.containerId);
    if (!container) {
      return;
    }
    const component = container.components.find(c => c.id === selection.component.id);
    if (!component) {
      return;
    }
    if (!groupMap.has(container.id)) {
      groupMap.set(container.id, { container, components: [] });
    }
    groupMap.get(container.id)!.components.push(component);
  });
  return groupMap;
};

/** Positions of the rects spread evenly between the first and the last one along one axis. */
const distribute = (
  rects: Rect[],
  start: (rect: Rect) => number,
  size: (rect: Rect) => number
): Array<{ rect: Rect; target: number }> => {
  const sorted = [...rects].sort((a, b) => start(a) - start(b));
  const min = start(sorted[0]);
  const last = sorted[sorted.length - 1];
  const max = start(last) + size(last);
  const total = sorted.reduce((sum, rect) => sum + size(rect), 0);
  const available = max - min - total;
  const gap = available > 0 ? available / (sorted.length - 1) : 0;
  let current = min;

  return sorted.map((rect, index) => {
    let target: number;
    if (index === 0) {
      target = min;
      current = min;
    } else if (index === sorted.length - 1) {
      target = max - size(rect);
    } else {
      const previous = sorted[index - 1];
      current = current + size(previous) + gap;
      target = current;
    }
    return { rect, target };
  });
};

/** Grid updates that align or distribute the selected components, per container and snapped to its grid. */
export const computeAlignmentUpdates = (
  containers: Container[],
  selected: SelectedComponentEntry[],
  mode: AlignmentMode
): ComponentUpdate[] => {
  const updates: ComponentUpdate[] = [];

  groupByContainer(containers, selected).forEach(({ container, components }) => {
    if (components.length < 2) {
      return;
    }
    const snap = Math.max(container.snapSize ?? 1, 1);
    const snapValue = (value: number) => Math.round(value / snap) * snap;
    const push = (rect: Rect, change: Partial<ContainerComponent>) => {
      updates.push({ componentId: rect.component.id, containerId: container.id, updates: change });
    };

    const rects: Rect[] = components.map(component => ({
      component,
      x: intOrDefault(component.gridX, 0),
      y: intOrDefault(component.gridY, 0),
      width: intOrDefault(component.gridWidth, DEFAULT_COMPONENT_WIDTH),
      height: intOrDefault(component.gridHeight, DEFAULT_COMPONENT_HEIGHT),
    }));

    switch (mode) {
      case 'left': {
        const minX = snapValue(Math.min(...rects.map(rect => rect.x)));
        rects.forEach(rect => push(rect, { gridX: minX }));
        break;
      }
      case 'right': {
        const maxRight = Math.max(...rects.map(rect => rect.x + rect.width));
        rects.forEach(rect => push(rect, { gridX: snapValue(maxRight - rect.width) }));
        break;
      }
      case 'top': {
        const minY = snapValue(Math.min(...rects.map(rect => rect.y)));
        rects.forEach(rect => push(rect, { gridY: minY }));
        break;
      }
      case 'bottom': {
        const maxBottom = Math.max(...rects.map(rect => rect.y + rect.height));
        rects.forEach(rect => push(rect, { gridY: snapValue(maxBottom - rect.height) }));
        break;
      }
      case 'horizontal-distribute': {
        if (rects.length < 3) {
          return;
        }
        distribute(rects, r => r.x, r => r.width)
          .forEach(({ rect, target }) => push(rect, { gridX: snapValue(target) }));
        break;
      }
      case 'vertical-distribute': {
        if (rects.length < 3) {
          return;
        }
        distribute(rects, r => r.y, r => r.height)
          .forEach(({ rect, target }) => push(rect, { gridY: snapValue(target) }));
        break;
      }
      default:
        break;
    }
  });

  return updates;
};
