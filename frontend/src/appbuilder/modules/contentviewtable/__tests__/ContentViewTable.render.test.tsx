/**
 * Rendering of the contentviewtable grid: the default case (one column) must
 * not change, multi-column configurations have to distribute rows correctly
 * and group headers have to span their column pairs.
 */
import { render, act } from '@testing-library/react';

// vi.mock instead of jest.mock, because only vi.mock is hoisted above the imports; t and i18n stay the same across
// renders as with the real useTranslation.
const i18nStub = vi.hoisted(() => ({
  t: (k: string, o?: any) => (o && o.defaultValue) || k,
  i18n: { language: 'en' }
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => i18nStub
}));

// A zustand store is a CALLABLE selector hook that also carries getState. The
// tile reads its record through usePageQuery (a selector call), so the mock is callable too.
const storeState = vi.hoisted(() => ({
  pageQueries: {} as Record<string, any>,
  queryStates: {} as Record<string, any>,
  runPageQuery: async () => [] as any[]
}));
const storeHook = vi.hoisted(() => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(hook.__state) : hook.__state);
  return hook;
});
storeHook.__state = storeState;
storeHook.getState = () => storeState;

vi.mock('../../../store', () => ({ useAppBuilderStore: storeHook }));

// The real AuthContext deliberately keeps its functions stable (useMemo +
// useCallback). New functions on every call would retrigger effects with
// these dependencies endlessly.
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));

vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => auth
}));

vi.mock('../../../services/MappingListService', () => ({
  __esModule: true,
  default: { getMappingListById: async () => ({ items: [] }) },
  setAuthContext: () => {}
}));

import { ContentViewTableComponent } from '../ContentViewTableComponent';
import { TableRow, TableStyle } from '../types';

const row = (id: string, label: string, column?: number): TableRow => ({
  id,
  label,
  column,
  variables: [{ id: `${id}-v`, name: 'name', valueType: 'text' }],
  formatting: {}
});

const renderTable = async (rows: TableRow[], style?: Partial<TableStyle>) => {
  const component = {
    id: 'cvt-test',
    type: 'contentviewtable',
    content: 'Test',
    properties: {
      rows: JSON.stringify(rows),
      ...(style ? { style: JSON.stringify(style) } : {})
    }
  } as any;

  let result: ReturnType<typeof render>;
  await act(async () => {
    result = render(<ContentViewTableComponent component={component} editMode={true} {...({} as any)} />);
  });
  return result!;
};

const cellTexts = (tr: Element) => Array.from(tr.querySelectorAll('td')).map(td => td.textContent);

describe('the standard case stays unchanged', () => {
  test('one column without groups: one header area, two cells per row, 30/70', async () => {
    const { container } = await renderTable([
      row('r1', 'Salutation'),
      row('r2', 'Name'),
      row('r3', 'Date of Birth')
    ]);

    const headRows = container.querySelectorAll('thead tr');
    expect(headRows).toHaveLength(1);

    const headCells = headRows[0].querySelectorAll('th');
    expect(headCells).toHaveLength(2);
    expect(Array.from(headCells).map(th => th.textContent)).toEqual(['Field', 'Value']);
    expect((headCells[0] as HTMLElement).style.width).toBe('30%');
    expect((headCells[1] as HTMLElement).style.width).toBe('70%');
    expect(headCells[0].getAttribute('colspan')).toBeNull();

    const bodyRows = container.querySelectorAll('tbody tr');
    expect(bodyRows).toHaveLength(3);
    bodyRows.forEach(tr => expect(tr.querySelectorAll('td')).toHaveLength(2));
    expect(Array.from(bodyRows).map(tr => tr.querySelector('td')!.textContent))
      .toEqual(['Salutation', 'Name', 'Date of Birth']);

    // no separator lines between column pairs in the single-column case
    container.querySelectorAll('td, th').forEach(cell => {
      expect((cell as HTMLElement).style.borderLeft).toBe('');
    });
  });

  test('columns: 1 set explicitly gives the same markup as no setting', async () => {
    const rows = [row('r1', 'Salutation'), row('r2', 'Name')];
    const plain = await renderTable(rows);
    const plainHtml = plain.container.innerHTML;
    plain.unmount();

    const explicit = await renderTable(rows, { columns: 1, columnGroups: [] });
    expect(explicit.container.innerHTML).toBe(plainHtml);
  });
});

describe('multi-column layout', () => {
  test('four column pairs of unequal length', async () => {
    const { container } = await renderTable([
      row('s1', 'Salutation', 0),
      row('s2', 'Name', 0),
      row('s3', 'Date of Birth', 0),
      row('s4', 'E-Mail Address', 0),
      row('a1', 'Address', 1),
      row('a2', 'City', 1),
      row('a3', 'Country', 1),
      row('e1', 'Display Name', 2),
      row('e2', 'Order Limit', 2),
      row('e3', 'Last Update', 2),
      row('e4', 'Lock Code', 2),
      row('b1', 'Postal Code', 3),
      row('b2', 'Shipping Date', 3),
      row('b3', 'Delivery Date', 3)
    ], { columns: 4 });

    const bodyRows = container.querySelectorAll('tbody tr');
    expect(bodyRows).toHaveLength(4);
    bodyRows.forEach(tr => expect(tr.querySelectorAll('td')).toHaveLength(8));

    // first grid row: the first entry of each of the four columns
    expect(cellTexts(bodyRows[0]).filter((_, i) => i % 2 === 0))
      .toEqual(['Salutation', 'Address', 'Display Name', 'Postal Code']);

    // fourth grid row: columns 2 and 4 are shorter -> empty cell pairs, no
    // wrapping into the next column
    const fourthRow = cellTexts(bodyRows[3]);
    expect(fourthRow[0]).toBe('E-Mail Address');
    expect(fourthRow[4]).toBe('Lock Code');
    expect([fourthRow[2], fourthRow[3], fourthRow[6], fourthRow[7]]).toEqual(['', '', '', '']);

    // the header row repeats Field/Value per column pair
    const headCells = container.querySelectorAll('thead tr th');
    expect(headCells).toHaveLength(8);
    expect((headCells[0] as HTMLElement).style.width).toBe('7.5%');
    expect((headCells[1] as HTMLElement).style.width).toBe('17.5%');
  });

  test('a row without a column stays in column 1', async () => {
    const { container } = await renderTable([
      row('r1', 'No column'),
      row('r2', 'Second column', 1),
      row('r3', 'Also no column')
    ], { columns: 2 });

    const bodyRows = container.querySelectorAll('tbody tr');
    expect(bodyRows).toHaveLength(2);
    expect(cellTexts(bodyRows[0])[0]).toBe('No column');
    expect(cellTexts(bodyRows[0])[2]).toBe('Second column');
    expect(cellTexts(bodyRows[1])[0]).toBe('Also no column');
    expect(cellTexts(bodyRows[1])[2]).toBe('');
  });
});

describe('group headings', () => {
  test('two groups over two column pairs each', async () => {
    const { container } = await renderTable([
      row('s1', 'Salutation', 0),
      row('b1', 'Postal Code', 3)
    ], {
      columns: 4,
      columnGroups: [
        { label: 'Customer Details', span: 2 },
        { label: 'Order Details', span: 2 }
      ]
    });

    const headRows = container.querySelectorAll('thead tr');
    expect(headRows).toHaveLength(2);

    const groupCells = headRows[0].querySelectorAll('th');
    expect(groupCells).toHaveLength(2);
    expect(Array.from(groupCells).map(th => th.textContent))
      .toEqual(['Customer Details', 'Order Details']);
    // span counts column pairs -> colSpan is twice that
    expect(Array.from(groupCells).map(th => th.getAttribute('colspan'))).toEqual(['4', '4']);
  });

  test('column pairs that are not covered get an empty heading', async () => {
    const { container } = await renderTable([
      row('r1', 'Score', 0)
    ], {
      columns: 2,
      columnGroups: [{ label: 'Engine Decision', span: 1 }]
    });

    const groupCells = container.querySelectorAll('thead tr')[0].querySelectorAll('th');
    expect(groupCells).toHaveLength(2);
    expect(groupCells[0].textContent).toBe('Engine Decision');
    expect(groupCells[0].getAttribute('colspan')).toBe('2');
    expect(groupCells[1].textContent).toBe('');
    expect(groupCells[1].getAttribute('colspan')).toBe('2');
  });

  test('groups appear even without the field/value header', async () => {
    const { container } = await renderTable([
      row('r1', 'Score', 0)
    ], {
      columns: 2,
      showHeader: false,
      columnGroups: [
        { label: 'Engine Decision', span: 1 },
        { label: 'Other Scores', span: 1 }
      ]
    });

    const headRows = container.querySelectorAll('thead tr');
    expect(headRows).toHaveLength(1);
    expect(Array.from(headRows[0].querySelectorAll('th')).map(th => th.textContent))
      .toEqual(['Engine Decision', 'Other Scores']);
  });
});

describe('link to another page', () => {
  // The tile receives its data via a global variable; without
  // dataset/detailQuery the incoming row is taken over directly.
  const withData = async (row: TableRow, payload: any) => {
    (window as any).capiscoSelectedRow = payload;
    try {
      return await renderTable([row]);
    } finally {
      delete (window as any).capiscoSelectedRow;
    }
  };

  const linkRow = (link: any): TableRow => ({
    id: 'r1',
    label: 'Order ID',
    variables: [{ id: 'r1-v', name: 'primary_order_id', valueType: 'text' }],
    formatting: {},
    concatenation: { link }
  });

  test('fixed parameters are sent in addition to the field values', async () => {
    // The value is in the field, the target page's column to filter on is on
    // the link. Without the fixed parameters the target page would not know
    // WHAT to filter on.
    const { container } = await withData(
      linkRow({
        enabled: true,
        linkType: 'page',
        urlTemplate: '',
        pageId: 75,
        params: { entity_id: 'primary_order_id' },
        constParams: { entity_column: 'ENTITY_KEY' }
      }),
      { primary_order_id: 'ITEM-1' }
    );

    const link = container.querySelector('a');
    expect(link).not.toBeNull();
    const target = new URL(link!.getAttribute('href')!, 'http://localhost');
    expect(target.pathname).toBe('/appbuilder/75/view');
    expect(target.searchParams.get('entity_id')).toBe('ITEM-1');
    expect(target.searchParams.get('entity_column')).toBe('ENTITY_KEY');
    expect(link!.textContent).toContain('ITEM-1');
  });

  test('without fixed parameters the field values are all there is', async () => {
    const { container } = await withData(
      linkRow({
        enabled: true,
        linkType: 'page',
        urlTemplate: '',
        pageId: 53,
        params: { order_id: 'primary_order_id' }
      }),
      { primary_order_id: 'ORD-9' }
    );

    const target = new URL(container.querySelector('a')!.getAttribute('href')!, 'http://localhost');
    expect(target.pathname).toBe('/appbuilder/53/view');
    expect(target.searchParams.get('order_id')).toBe('ORD-9');
    expect(target.searchParams.get('entity_column')).toBeNull();
  });

  test('counter-check: a row without a link does not get one', async () => {
    const { container } = await withData(
      {
        id: 'r1',
        label: 'Order ID',
        variables: [{ id: 'r1-v', name: 'primary_order_id', valueType: 'text' }],
        formatting: {}
      },
      { primary_order_id: 'ITEM-1' }
    );

    expect(container.querySelector('a')).toBeNull();
  });
});
