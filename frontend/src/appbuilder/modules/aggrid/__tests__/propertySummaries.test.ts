/**
 * The collapsed grid sections tell the author what is configured without
 * opening them. The summaries are pure functions of the stored properties.
 */
import {
  actionBarSummary,
  actionColumnsSummary,
  columnsSummary,
  filtersSummary,
  generalSummary,
  gridOptionsSummary,
  paginationSummary
} from '../properties/summaries';

const t = (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(options[name] ?? ''));

describe('grid section summaries', () => {
  test('columns: total, hidden and pinned; one column reads singular; loading and empty say so', () => {
    const configs = {
      a: { field: 'a', hidden: true },
      b: { field: 'b', sticky: true },
      c: { field: 'c', hidden: true },
      gone: { field: 'gone', hidden: true }
    };
    expect(columnsSummary(['a', 'b', 'c', 'd'], configs, t)).toBe('4 columns · 2 hidden · 1 pinned');
    // Configs of columns the source no longer delivers do not count.
    expect(columnsSummary(['d'], configs, t)).toBe('1 column');
    expect(columnsSummary([], configs, t)).toBe('No columns');
    expect(columnsSummary(['a'], configs, t, true)).toBe('Loading...');
  });

  test('general: page query wins; otherwise the dataset name, own SQL, row limit and link columns', () => {
    expect(generalSummary({ dataset: '9', properties: { queryName: 'tickets', query: 'SELECT 1' } }, t)).toBe('Page query: tickets');
    expect(
      generalSummary({ dataset: '9', properties: { query: 'SELECT 1', dataLimit: '500', linkColumns: '{"id":{"pageId":3},"x":{"url":"u"}}' } }, t, [
        { id: 9, name: 'Tickets' }
      ])
    ).toBe('Tickets · own SQL · 500 rows · 2 link columns');
    expect(generalSummary({ properties: {} }, t)).toBe('Not configured');
    // Broken link JSON is not counted, and does not break the header.
    expect(generalSummary({ dataset: '9', properties: { linkColumns: '{oops' } }, t)).toBe('Dataset 9');
  });

  test('grid options: theme family, row height and selection mode', () => {
    expect(gridOptionsSummary({}, t)).toBe('Alpine · rows 40 px · multi select');
    expect(gridOptionsSummary({ theme: 'ag-theme-balham-dark', rowHeight: '32', rowSelectionMode: 'single' }, t)).toBe('Balham · rows 32 px · single select');
    expect(gridOptionsSummary({ enableRowSelection: 'false', rowSelectionMode: 'single' }, t)).toBe('Alpine · rows 40 px · no selection');
  });

  test('action columns, filters, pagination, editing and action bar', () => {
    expect(actionColumnsSummary({}, t)).toBe('None');
    expect(actionColumnsSummary({ showRowSelector: 'true', showCheckbox: 'false', rowActions: '[{"id":"a"},{"id":"b"}]' }, t)).toBe(
      'Row selector · 2 row actions'
    );

    expect(filtersSummary({}, t)).toBe('None');
    expect(
      filtersSummary({ filters: '[{"column":"a","required":true},{"column":"b"}]', defaultSystemFilters: '[{"column":"t"}]', showFilterPanel: 'true' }, t)
    ).toBe('2 filters · 1 required · 1 default · panel shown');

    expect(paginationSummary({}, t)).toBe('Server: automatic · 10 per page');
    expect(paginationSummary({ serverPagination: 'false', pagination: 'false' }, t)).toBe('Browser · no pager');
    expect(paginationSummary({ serverPagination: 'true', pageSize: '50', countMode: 'exact' }, t)).toBe('Server · 50 per page · exact total');

    expect(actionBarSummary({ actionButtons: '[{"id":"x"}]' }, t)).toBe('Off');
    expect(actionBarSummary({ showActionBar: 'true', actionButtons: '[{"id":"x"}]', compactActions: 'true' }, t)).toBe('1 button · collapsed');
    expect(actionBarSummary({ showActionBar: 'true' }, t)).toBe('no buttons');
  });
});
