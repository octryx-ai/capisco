/**
 * A comparison column of a chart query carries the label of its metric; the legend must name the offset so the two
 * series differ ("Tickets" twice).
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ChartComponent } from '../ChartComponent';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const translate = vi.hoisted(() => (key: string, o?: any) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? '')));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translate }) }));

const ROWS = [{ received_at: '2026-11-03T00:00:00', tickets: 5, cases__prev_1w: 3 },
  { received_at: '2026-11-04T00:00:00', tickets: 7, cases__prev_1w: 4 }];
const CHART = { columns: [{ name: 'received_at', role: 'x' }, { name: 'tickets', role: 'metric', label: 'Tickets' },
  { name: 'cases__prev_1w', role: 'compare', label: 'Tickets', offset: '1 week' }] };
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: true, data: ROWS, chart: CHART, loading: false, error: null, row: null, run: () => {}, truncated: false }),
  usePageQueryNames: () => []
}));
vi.mock('../../../utils/tenants', () => ({ needsTenants: () => false, useTenants: () => {} }));

test('the comparison series is named with its offset, the current one keeps the metric label', () => {
  render(<ChartComponent component={{ id: 'c1', type: 'chart', content: 'Tickets',
    properties: { queryName: 'tickets', chartType: 'line', xField: 'received_at', yFields: 'tickets,cases__prev_1w' } } as any} />);
  expect(screen.getByText('Tickets · 1 week(s) earlier')).toBeTruthy();
  expect(screen.getAllByText('Tickets').length).toBeGreaterThanOrEqual(2);   // title and the current series
});
