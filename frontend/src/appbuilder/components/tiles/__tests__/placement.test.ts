import type { Container, ContainerComponent } from '../../../types';
import { duplicateTile, placeTile, removeTile, restoreTile, withStartSize } from '../placement';
import { withTileCopied } from '../copyToPage';

const rows = (components: ContainerComponent[]): Container => ({
  id: 'c',
  type: 'container',
  layout: '',
  layoutType: 'columns',
  columnCount: 12,
  columnGap: 16,
  columnFlow: 'rows',
  components
});
const tile = (id: string, column: number, span: number, row: number, type = 'bignumber'): ContainerComponent => ({
  id,
  type,
  content: '',
  column,
  columnSpan: span,
  columnRow: row,
  properties: {}
});
const fresh = (type: string): ContainerComponent => ({ id: `new-${type}`, type, content: '', properties: {} });
const cell = (c: Container, id: string) => {
  const x = c.components.find(item => item.id === id)!;
  return [x.column, x.columnSpan, x.columnRow];
};

describe('a new tile in a 12-column "rows" section (the generated pages)', () => {
  test('goes into the free space at the right of the last row when it fits there', () => {
    const c = placeTile(rows([tile('a', 0, 3, 0), tile('b', 3, 3, 0)]), fresh('bignumber'));
    expect(cell(c, 'new-bignumber')).toEqual([6, 3, 0]);
  });
  test('opens a new row below everything when the last row is full', () => {
    const c = placeTile(rows([tile('a', 0, 6, 0, 'chart'), tile('b', 6, 6, 0, 'chart')]), fresh('chart'));
    expect(cell(c, 'new-chart')).toEqual([0, 6, 1]);
  });
  test('after a tile: beside it when there is room, else right below it and later rows move down', () => {
    const base = rows([tile('a', 0, 3, 0), tile('b', 3, 9, 0, 'chart'), tile('c', 0, 12, 1, 'chart')]);
    const below = placeTile(base, fresh('chart'), 'a');
    expect(cell(below, 'new-chart')).toEqual([0, 6, 1]);
    expect(cell(below, 'c')).toEqual([0, 12, 2]);
    expect(cell(below, 'b')).toEqual([3, 9, 0]);
    // order in the list: right after its anchor
    expect(below.components.map(x => x.id)).toEqual(['a', 'new-chart', 'b', 'c']);
    const beside = placeTile(rows([tile('a', 0, 3, 0)]), fresh('bignumber'), 'a');
    expect(cell(beside, 'new-bignumber')).toEqual([3, 3, 0]);
  });
  test('an empty section starts at the top left', () => {
    expect(cell(placeTile(rows([]), fresh('aggrid')), 'new-aggrid')).toEqual([0, 12, 0]);
  });
});

describe('other containers keep their own way of placing', () => {
  test('stacks: below the anchor in its column; at the end a full-width stack', () => {
    const stacks: Container = { id: 's', type: 'container', layout: '', layoutType: 'columns', columnCount: 3, components: [tile('a', 1, 1, 0)] };
    const after = placeTile(stacks, fresh('chart'), 'a');
    expect(after.components[1]).toMatchObject({ id: 'new-chart', column: 1, columnSpan: 1 });
    expect(placeTile(stacks, fresh('chart')).components[1]).toMatchObject({ column: 0, columnSpan: 3 });
  });
  test('full width: list order only; free grid: below everything', () => {
    const full: Container = { id: 'f', type: 'container', layout: '', layoutType: 'full-width', components: [fresh('a'), fresh('b')] };
    expect(placeTile(full, fresh('chart'), 'new-a').components.map(x => x.id)).toEqual(['new-a', 'new-chart', 'new-b']);
    const grid: Container = {
      id: 'g',
      type: 'container',
      layout: 'grid',
      components: [{ ...fresh('a'), gridX: 0, gridY: 0, gridWidth: 300, gridHeight: 200 }]
    };
    expect(placeTile(grid, fresh('chart')).components[1]).toMatchObject({ gridX: 0, gridY: 216 });
  });
  test('a tile placed beside a tile of a section tab belongs to that tab', () => {
    const c = rows([{ ...tile('a', 0, 3, 0), properties: { sectionTab: 'history' } }]);
    expect(placeTile(c, fresh('bignumber'), 'a').components[1].properties).toEqual({ sectionTab: 'history' });
  });
});

test('a new drawing in a flow section gets a start height (a chart without chartHeight would draw nothing); figures size themselves', () => {
  expect(withStartSize(fresh('chart'), rows([])).properties).toEqual({ chartHeight: '260' });
  expect(withStartSize({ ...fresh('chart'), properties: { chartHeight: '400' } }, rows([])).properties).toEqual({ chartHeight: '400' });
  expect(withStartSize(fresh('heatmap'), rows([])).flowHeight).toBe(300);
  expect(withStartSize(fresh('bignumber'), rows([]))).toEqual(fresh('bignumber'));
  expect(withStartSize(fresh('chart'), { id: 'g', type: 'container', layout: 'grid', components: [] })).toEqual(fresh('chart'));
});

describe('duplicate, remove, undo', () => {
  test('a duplicate is a full copy with a fresh id, placed right after its original with the same span', () => {
    const original = {
      ...tile('a', 0, 4, 0, 'chart'),
      content: 'Cancellations',
      properties: { queryName: 'cancellations', chartType: 'line' },
      events: { click: [] }
    } as ContainerComponent;
    const result = duplicateTile(rows([original]), 'a')!;
    expect(result.copy.id).not.toBe('a');
    expect(result.copy).toMatchObject({
      type: 'chart',
      content: 'Cancellations',
      properties: { queryName: 'cancellations', chartType: 'line' },
      column: 4,
      columnSpan: 4,
      columnRow: 0
    });
    expect(result.copy.properties).not.toBe(original.properties);
  });
  test('remove then undo gives the same container back', () => {
    const before = rows([tile('a', 0, 3, 0), tile('b', 3, 3, 0), tile('c', 6, 3, 0)]);
    const { container, removed } = removeTile(before, 'b')!;
    expect(container.components.map(x => x.id)).toEqual(['a', 'c']);
    expect(restoreTile(container, removed)).toEqual(before);
    // undo twice changes nothing
    expect(restoreTile(restoreTile(container, removed), removed)).toEqual(before);
  });
});

describe('copy to another page', () => {
  const chartQuery = { name: 'cancellations', kind: 'chart', datasetId: 45, sql: '', chart: { measures: [] } } as any;
  const component = {
    ...tile('t', 6, 6, 3, 'chart'),
    properties: { queryName: 'cancellations', sectionTab: 'x', visibleWhen: '{{ queries.cancellations.data.length > 0 }}' }
  };
  test('the tile and its query land in a new section at the end; unknown keys of the target stay', () => {
    const target = { containers: [{ id: 'k', type: 'container', components: [] }], settings: { title: 'Other' }, custom: { keep: 1 } };
    const { document } = withTileCopied(target, component, { cancellations: chartQuery });
    expect(document.custom).toEqual({ keep: 1 });
    expect(document.settings).toEqual({ title: 'Other' });
    const containers = document.containers as Container[];
    expect(containers).toHaveLength(2);
    // a new section on the free grid, the tile at its start, half the width (a chart)
    expect(containers[1]).toMatchObject({ layoutType: 'absolute-grid', freeGrid: {}, autoCompact: 'vertical' });
    expect(containers[1].components[0]).toMatchObject({ type: 'chart', gridX: 0, gridY: 0, gridWidth: 600 });
    expect(containers[1].components[0]).not.toHaveProperty('column');
    expect(containers[1].components[0].properties).toEqual({ queryName: 'cancellations', visibleWhen: '{{ queries.cancellations.data.length > 0 }}' });
    expect(document.queries).toEqual([chartQuery]);
  });
  test('the same query is reused, a different one of the same name stays and the copy gets a free name', () => {
    expect(withTileCopied({ containers: [], queries: [chartQuery] }, component, { cancellations: chartQuery }).document.queries).toEqual([chartQuery]);
    const other = { ...chartQuery, datasetId: 7 };
    const { document, renamed } = withTileCopied({ containers: [], queries: [other] }, component, { cancellations: chartQuery });
    expect(renamed).toEqual({ cancellations: 'cancellations_2' });
    expect(document.queries).toEqual([other, { ...chartQuery, name: 'cancellations_2' }]);
    const props = (document.containers as Container[])[0].components[0].properties;
    expect(props).toEqual({ queryName: 'cancellations_2', visibleWhen: '{{ queries.cancellations_2.data.length > 0 }}' });
  });
});
