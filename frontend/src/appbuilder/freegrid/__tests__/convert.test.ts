import { act } from '@testing-library/react';
import { useAppBuilderStore } from '../../store';
import type { Container, ContainerComponent } from '../../types';
import { columnsToFreeGrid, convertBlocker } from '../convert';
import { firstOverlap } from '../layout';
import { freeGridOf, isFreeGrid, itemsOf } from '../model';
import { slotsOf } from '../slots';

/** A generated monitoring page's shape: 12 columns in rows, figures with their "no data" message on
 * the same cell, a chart over the full width, a context column on the right over two rows. */
const rowsSection = (): Container =>
  ({
    id: 'kpis',
    type: 'container',
    layout: '',
    layoutType: 'columns',
    columnCount: 12,
    columnGap: 16,
    minColumnWidth: 58,
    columnFlow: 'rows',
    components: [
      {
        id: 'req',
        type: 'bignumber',
        column: 0,
        columnSpan: 3,
        columnRow: 0,
        properties: { visibleWhen: '{{ queries.r.loading || queries.r.data[0]?.value != null }}' }
      },
      {
        id: 'req-empty',
        type: 'stat',
        column: 0,
        columnSpan: 3,
        columnRow: 0,
        properties: { visibleWhen: '{{ !queries.r.loading && queries.r.data[0]?.value == null }}' }
      },
      { id: 'lat', type: 'bignumber', column: 3, columnSpan: 3, columnRow: 0, properties: {} },
      { id: 'err', type: 'bignumber', column: 6, columnSpan: 3, columnRow: 0, properties: {} },
      { id: 'side', type: 'text', column: 9, columnSpan: 3, columnRow: 0, columnRowSpan: 2, properties: {} },
      { id: 'chart', type: 'chart', column: 0, columnSpan: 9, columnRow: 1, flowHeight: 300, properties: { chartHeight: '260' } }
    ]
  }) as any;

/** The default flow: stacks in three columns, one tile over two columns, a status line below them. */
const stacksSection = (): Container =>
  ({
    id: 'detail',
    type: 'container',
    layout: '',
    layoutType: 'columns',
    columnCount: 3,
    columnGap: 12,
    stackGap: 12,
    collapsible: true,
    disclosureTitle: 't:page.more',
    components: [
      { id: 'a', type: 'text', column: 0, columnSpan: 1, properties: {} },
      { id: 'b', type: 'text', column: 0, columnSpan: 1, properties: {} },
      { id: 'c', type: 'keyvalue', column: 1, columnSpan: 2, properties: {} },
      { id: 'status', type: 'text', column: 0, columnSpan: 3, properties: {} }
    ]
  }) as any;

const heights: Record<string, number> = { req: 118, 'req-empty': 96, lat: 118, err: 118, side: 400, a: 80, b: 140, c: 300, status: 40 };
const measured = (c: ContainerComponent) => heights[c.id];
const convert = (container: Container) => ({ ...container, ...columnsToFreeGrid(container, measured) }) as Container;
const cells = (container: Container) => new Map(itemsOf(container.components, freeGridOf(container)).map(i => [i.id, i]));

describe('convert a columns section to the free grid', () => {
  test('rows: columns become exact cells (12 -> 24), every row keeps its top, alternatives keep one cell', () => {
    const after = convert(rowsSection());
    expect(isFreeGrid(after)).toBe(true);
    expect(after.layoutType).toBe('absolute-grid');
    const c = cells(after);
    // x and width exactly twice the column and span
    for (const tile of rowsSection().components) {
      expect(c.get(tile.id)!.x).toBe(tile.column! * 2);
      expect(c.get(tile.id)!.w).toBe(tile.columnSpan! * 2);
    }
    // row 0 shares its top; row 1 starts below the highest single-row tile of row 0 (118 px) and the gap (16 px)
    expect(new Set(['req', 'lat', 'err', 'side'].map(id => c.get(id)!.y))).toEqual(new Set([0]));
    expect(c.get('chart')!.y * 10).toBeCloseTo(118 + 16, -1);
    // the context column spans both rows: it ends where the chart ends
    expect(c.get('side')!.y + c.get('side')!.h).toBe(c.get('chart')!.y + c.get('chart')!.h);
    // the figure and its message: still one place, so the editor shows them as one slot
    expect(c.get('req')).toEqual({ ...c.get('req-empty')!, id: 'req' });
    const slots = slotsOf(after.components, [...c.values()]);
    expect(slots.find(s => s.id === 'req')!.members.map(m => m.id)).toEqual(['req', 'req-empty']);
    expect(firstOverlap(slots.map(s => s.item))).toBeNull();
  });

  test('stacks: order and stacking stay, the wide line goes below the stacks, the visible gap stays the same', () => {
    const after = convert(stacksSection());
    const c = cells(after);
    expect(freeGridOf(after)).toMatchObject({ columns: 24, gap: 12 });
    expect([c.get('a')!.x, c.get('a')!.w, c.get('c')!.x, c.get('c')!.w, c.get('status')!.w]).toEqual([0, 8, 8, 16, 24]);
    expect(c.get('a')!.y).toBe(0);
    // "b" directly under "a": 80 px tile + 12 px gap
    expect(c.get('b')!.y * 10).toBeCloseTo(80 + 12, -1);
    // the status line under the taller of the two stacks (a+b = 232 px, c = 300 px), + the grid gap
    expect(c.get('status')!.y * 10).toBeCloseTo(300 + 12, -1);
    expect(firstOverlap([...c.values()])).toBeNull();
  });

  test('nothing is lost: the columns fields stay, a folded "details" section becomes a titled section that starts folded', () => {
    const before = stacksSection();
    const after = convert(before);
    after.components.forEach((tile, i) => {
      expect(tile).toMatchObject(before.components[i]);
      expect(tile).toEqual(
        expect.objectContaining({ gridX: expect.any(Number), gridY: expect.any(Number), gridWidth: expect.any(Number), gridHeight: expect.any(Number) })
      );
    });
    expect(after).toMatchObject({ columnCount: 3, collapsible: true, disclosureTitle: 't:page.more', sectionTitle: 't:page.more', sectionCollapsed: true });
  });

  test('not offered where the free grid has no equivalent', () => {
    expect(convertBlocker(rowsSection())).toBeNull();
    expect(convertBlocker({ ...rowsSection(), sectionTabs: '[{"id":"a","label":"A"}]' })).toBe('tabs');
    expect(convertBlocker({ ...rowsSection(), columnFlow: 'regions' })).toBe('regions');
    expect(convertBlocker({ ...rowsSection(), columnWidths: '2,1' })).toBe('widths');
  });

  test('one step of the history: undo gives back the section exactly as it was, redo the converted one', () => {
    const store = () => useAppBuilderStore.getState();
    const original = rowsSection();
    act(() => {
      store().setContainers([original], { pushToHistory: false });
      store().clearHistory();
    });
    const snapshot = JSON.stringify(store().containers);
    act(() => store().updateContainer('kpis', columnsToFreeGrid(store().containers[0], measured), { pushToHistory: true }));
    expect(isFreeGrid(store().containers[0])).toBe(true);
    const converted = JSON.stringify(store().containers);
    act(() => store().undo());
    expect(JSON.stringify(store().containers)).toBe(snapshot);
    act(() => store().redo());
    expect(JSON.stringify(store().containers)).toBe(converted);
    // the saved document carries only the added fields: switching the layout type back gives the old columns
    const saved = JSON.parse(store().buildLayoutJson()).containers[0];
    expect({ ...saved, layoutType: 'columns' }).toMatchObject(original);
  });
});
