/**
 * Distribution of rows across several label/value column pairs and assembly of
 * the group header row (pure logic, no rendering).
 */
import { buildColumnGrid, getColumnCount, resolveColumnGroups, parseStyle } from '../contentViewTablePresentation';
import { TableRow } from '../types';

const ids = (cells: (TableRow | null)[]) => cells.map(cell => (cell ? cell.id : null));

const row = (id: string, column?: number): TableRow => ({
  id,
  label: id,
  column,
  variables: [],
  formatting: {}
});

describe('getColumnCount', () => {
  test('missing or invalid values give one column', () => {
    expect(getColumnCount(undefined)).toBe(1);
    expect(getColumnCount(0)).toBe(1);
    expect(getColumnCount(-3)).toBe(1);
    expect(getColumnCount(NaN)).toBe(1);
  });

  test('valid values are taken over and capped', () => {
    expect(getColumnCount(4)).toBe(4);
    expect(getColumnCount(99)).toBe(6);
  });
});

describe('buildColumnGrid', () => {
  test('standard case: one column, order unchanged', () => {
    const rows = [row('a'), row('b'), row('c')];
    const grid = buildColumnGrid(rows, undefined);

    expect(grid).toHaveLength(3);
    expect(grid.map(cells => cells.length)).toEqual([1, 1, 1]);
    expect(grid.map(cells => ids(cells)[0])).toEqual(['a', 'b', 'c']);
  });

  test('rows without a column stay in column 0', () => {
    const rows = [row('a'), row('b', 1), row('c')];
    const grid = buildColumnGrid(rows, 2);

    expect(grid).toHaveLength(2);
    expect(ids(grid[0])).toEqual(['a', 'b']);
    expect(ids(grid[1])).toEqual(['c', null]);
  });

  test('a multi-column split with unequal columns fills the gaps with null', () => {
    const rows = [
      row('s1', 0), row('s2', 0), row('s3', 0), row('s4', 0),
      row('a1', 1), row('a2', 1), row('a3', 1),
      row('e1', 2), row('e2', 2), row('e3', 2), row('e4', 2),
      row('b1', 3), row('b2', 3), row('b3', 3)
    ];
    const grid = buildColumnGrid(rows, 4);

    // the longest column determines the row count, every grid row is rectangular
    expect(grid).toHaveLength(4);
    grid.forEach(cells => expect(cells).toHaveLength(4));

    expect(ids(grid[0])).toEqual(['s1', 'a1', 'e1', 'b1']);
    expect(ids(grid[3])).toEqual(['s4', null, 'e4', null]);
  });

  test('column values that are too large land in the last existing column', () => {
    const grid = buildColumnGrid([row('a', 5)], 2);
    expect(ids(grid[0])).toEqual([null, 'a']);
  });

  test('without rows an empty grid is produced', () => {
    expect(buildColumnGrid([], 3)).toEqual([]);
  });
});

describe('resolveColumnGroups', () => {
  test('without groups the header stays empty', () => {
    expect(resolveColumnGroups(undefined, 4)).toEqual([]);
    expect(resolveColumnGroups([], 4)).toEqual([]);
  });

  test('the spans cover the column pairs completely', () => {
    const groups = resolveColumnGroups(
      [{ label: 'Customer Details', span: 2 }, { label: 'Order Details', span: 2 }],
      4
    );

    expect(groups).toEqual([
      { label: 'Customer Details', span: 2 },
      { label: 'Order Details', span: 2 }
    ]);
  });

  test('the remainder without a heading is added as an empty group', () => {
    const groups = resolveColumnGroups([{ label: 'Engine Decision', span: 1 }], 3);

    expect(groups).toEqual([
      { label: 'Engine Decision', span: 1 },
      { label: '', span: 2 }
    ]);
  });

  test('spans that are too wide are clamped to the remaining columns', () => {
    const groups = resolveColumnGroups(
      [{ label: 'A', span: 5 }, { label: 'B', span: 2 }],
      2
    );

    expect(groups).toEqual([{ label: 'A', span: 2 }]);
  });
});

describe('parseStyle', () => {
  test('the default is one column without groups', () => {
    const style = parseStyle(undefined);
    expect(style.columns).toBe(1);
    expect(style.columnGroups).toEqual([]);
  });

  test('stored values are taken over', () => {
    const style = parseStyle(JSON.stringify({ columns: 4, columnGroups: [{ label: 'A', span: 2 }] }));
    expect(style.columns).toBe(4);
    expect(style.columnGroups).toEqual([{ label: 'A', span: 2 }]);
  });
});
