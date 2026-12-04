import { describe, expect, it } from 'vitest';
import type { Layout } from 'react-grid-layout';
import { computeColumnGeometry, snapItemsToColumns } from '../absolutegrid/columnLayout';
import { computeGridMetrics, convertPxToUnits, snapDimensionTo, snapPositionTo } from '../absolutegrid/gridUnitMath';
import { dockRects } from '../absolutegrid/dockingSnap';
import { storedGeometryFor } from '../absolutegrid/storedGeometry';

describe('gridUnitMath', () => {
  it('converts pixels to units with a lower bound', () => {
    expect(convertPxToUnits(100, 20)).toBe(5);
    expect(convertPxToUnits(0, 20, 3)).toBe(3);
    expect(convertPxToUnits(Number.NaN, 20)).toBe(1);
  });

  it('snaps positions and dimensions to the snap size', () => {
    expect(snapPositionTo(23, 10)).toBe(20);
    expect(snapPositionTo(-5, 10)).toBe(0);
    expect(snapDimensionTo(2, 10)).toBe(10);
  });

  it('never measures narrower than 480px and keeps the 1200px reference', () => {
    const metrics = computeGridMetrics(300, null, 10);
    expect(metrics.width).toBe(480);
    expect(metrics.refColWidth * metrics.cols).toBeCloseTo(1200);
    expect(metrics.rowHeight).toBe(10);
  });
});

describe('columnLayout', () => {
  it('splits the grid into equal columns, the remainder going to the first ones', () => {
    const geometry = computeColumnGeometry(3, 43)!;
    expect(geometry.widths).toEqual([15, 14, 14]);
    expect(geometry.starts).toEqual([0, 15, 29]);
    expect(geometry.columnOf(27)).toBe(2);
    expect(computeColumnGeometry(0, 43)).toBeNull();
  });

  it('keeps undragged tiles in their stored column and slides overlaps down', () => {
    const geometry = computeColumnGeometry(2, 40)!;
    const refColWidth = 1200 / 40;
    const components: any[] = [
      { id: 'a', type: 't', gridX: 0 },
      { id: 'b', type: 't', gridX: 0 }
    ];
    const items: Layout[] = [
      { i: 'a', x: 0, y: 0, w: 20, h: 4 },
      { i: 'b', x: 18, y: 2, w: 20, h: 4 }
    ];
    snapItemsToColumns(items, components, geometry, refColWidth);
    expect(items[1]).toMatchObject({ x: 0, w: 20, y: 4 });
  });
});

describe('dockingSnap', () => {
  it('docks a rect to the left container edge within the threshold', () => {
    const rectInfo = [
      { item: { i: 'a', x: 0, y: 0, w: 1, h: 1 }, rect: { gridX: 5, gridY: 100, gridWidth: 50, gridHeight: 50 } },
      { item: { i: 'b', x: 0, y: 0, w: 1, h: 1 }, rect: { gridX: 400, gridY: 400, gridWidth: 50, gridHeight: 50 } }
    ];
    const highlights = dockRects(rectInfo, 8, 1000, value => value);
    expect(rectInfo[0].rect.gridX).toBe(0);
    expect(highlights.map(h => h.key)).toContain('neighbor-a');
  });
});

describe('storedGeometry', () => {
  it('stores auto width in reference pixels and fixed width in screen pixels', () => {
    const metrics = { colWidth: 10, refColWidth: 20 };
    const item = { i: 'a', x: 2, y: 0, w: 3, h: 1 };
    const rect = { gridX: 20, gridY: 40, gridWidth: 30, gridHeight: 60 };
    expect(storedGeometryFor(item, rect, [{ id: 'a', type: 't' } as any], metrics, null))
      .toEqual({ gridX: 40, gridY: 40, gridWidth: 60, gridHeight: 60 });
    expect(storedGeometryFor(item, rect, [{ id: 'a', type: 't', properties: { autoWidth: false } } as any], metrics, null).gridWidth)
      .toBe(30);
  });
});
