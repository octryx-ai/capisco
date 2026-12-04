import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { orderCategories } from '../categoryOrder';
import { HeatmapComponent } from '../HeatmapComponent';
import { HeatmapProperties } from '../HeatmapProperties';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) =>
  String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(o?.[name] ?? '')), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
afterEach(cleanup);

// The weekday labels as the analytics query returns them: no stable order from a GROUP BY.
const WEEKDAYS = ['2 Tue', '7 Sun', '6 Sat', '4 Thu', '3 Wed', '5 Fri', '1 Mon'];

describe('heatmap category order', () => {
  it('auto sorts number-prefixed labels naturally (Monday first, 10 after 2) and keeps plain text in query order', () => {
    expect(orderCategories(WEEKDAYS)).toEqual(['1 Mon', '2 Tue', '3 Wed', '4 Thu', '5 Fri', '6 Sat', '7 Sun']);
    expect(orderCategories(['10-20', '2-10', '0-2'])).toEqual(['0-2', '2-10', '10-20']);
    expect(orderCategories(['12', '3', '07'])).toEqual(['3', '07', '12']);
    expect(orderCategories(['Rejected', 'Approved', 'not marked'])).toEqual(['Rejected', 'Approved', 'not marked']);
  });

  it('query keeps the rows\' order, natural sorts any text, a sort key wins and unkeyed categories follow', () => {
    expect(orderCategories(WEEKDAYS, 'query')).toEqual(WEEKDAYS);
    expect(orderCategories(['b', 'A', 'c'], 'natural')).toEqual(['A', 'b', 'c']);
    const keys = new Map([['Approved', 3], ['Rejected', 1]]);
    expect(orderCategories(['not marked', 'Approved', 'Rejected'], 'auto', keys)).toEqual(['Rejected', 'Approved', 'not marked']);
  });

  it('draws the rows Monday first and the columns by their sort field', () => {
    query.data = [
      ...WEEKDAYS.map((weekday) => ({ weekday, result: 'N', result_ord: 3, n: 1 })),
      { weekday: '3 Wed', result: 'Y frictionless', result_ord: 1, n: 2 },
      { weekday: '3 Wed', result: 'Y after challenge', result_ord: 2, n: 2 }
    ];
    render(<HeatmapComponent component={{ id: 'h', type: 'heatmap', content: 'Grid', properties: {
      queryName: 'q', xField: 'result', yField: 'weekday', valueField: 'n', agg: 'sum', xSortField: 'result_ord' } } as any} editMode={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    const rows = screen.getAllByRole('row').slice(1).map((r) => Array.from(r.querySelectorAll('td')).slice(0, 2).map((c) => c.textContent));
    expect(rows.map((r) => r[0]).filter((v, i, a) => a.indexOf(v) === i)).toEqual(['1 Mon', '2 Tue', '3 Wed', '4 Thu', '5 Fri', '6 Sat', '7 Sun']);
    expect(rows.slice(0, 3).map((r) => r[1])).toEqual(['Y frictionless', 'Y after challenge', 'N']);
  });

  it('the panel stores the order mode and the sort field', () => {
    const update = vi.fn();
    render(<HeatmapProperties component={{ id: 'h', type: 'heatmap', properties: {} } as any} containerId="c" onUpdateComponent={update} />);
    fireEvent.change(screen.getByLabelText('Y order'), { target: { value: 'query' } });
    expect(update.mock.calls.at(-1)[2].properties.yOrder).toBe('query');
    fireEvent.change(screen.getByLabelText('X sort field (optional)'), { target: { value: 'result_ord' } });
    expect(update.mock.calls.at(-1)[2].properties.xSortField).toBe('result_ord');
  });
});
