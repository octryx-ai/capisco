import type { ContainerComponent } from '../types';
import type { ComponentUpdate } from './selectedComponents';

/** Groups widgets by (section tab, column row) and sorts each row left to right. */
const rowsLeftToRight = (comps: ContainerComponent[]): ContainerComponent[][] => {
  const byRow = new Map<string, ContainerComponent[]>();
  comps.forEach(c => {
    const key = `${c.properties?.sectionTab || ''}::${c.columnRow ?? 'stack'}`;
    const list = byRow.get(key) || [];
    list.push(c);
    byRow.set(key, list);
  });
  return [...byRow.values()].map(rowComps => [...rowComps].sort((a, b) => (a.column ?? 0) - (b.column ?? 0)));
};

/** Gives every widget the same span; widgets sharing a row are packed left to right when they fit. */
export const columnSpanUpdates = (
  comps: ContainerComponent[],
  containerId: string,
  span: number,
  colCount: number
): ComponentUpdate[] => {
  const updates: ComponentUpdate[] = [];
  rowsLeftToRight(comps).forEach(sorted => {
    if (sorted.length > 1 && span * sorted.length <= colCount) {
      let cursor = 0;
      sorted.forEach(c => {
        updates.push({ componentId: c.id, containerId, updates: { column: cursor, columnSpan: span } });
        cursor += span;
      });
    } else {
      sorted.forEach(c => {
        const start = Math.min(Math.max(0, c.column ?? 0), colCount - 1);
        updates.push({ componentId: c.id, containerId, updates: { columnSpan: Math.max(1, Math.min(span, colCount - start)) } });
      });
    }
  });
  return updates;
};

/** Splits the columns evenly between the widgets of each row; leftover columns go to the first widgets. */
export const distributeColumnUpdates = (
  comps: ContainerComponent[],
  containerId: string,
  colCount: number
): ComponentUpdate[] => {
  const updates: ComponentUpdate[] = [];
  rowsLeftToRight(comps).forEach(sorted => {
    const n = sorted.length;
    const base = Math.max(1, Math.floor(colCount / n));
    const rem = Math.max(0, colCount - base * n);
    let cursor = 0;
    sorted.forEach((c, idx) => {
      const span = Math.min(colCount - cursor, base + (idx < rem ? 1 : 0));
      updates.push({ componentId: c.id, containerId, updates: { column: cursor, columnSpan: Math.max(1, span) } });
      cursor = Math.min(colCount - 1, cursor + span);
    });
  });
  return updates;
};
