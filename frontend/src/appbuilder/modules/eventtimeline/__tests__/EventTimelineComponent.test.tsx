/**
 * The widget end to end in jsdom: pins from a page query, the legend hides a
 * category, a click on a pin selects its row for the page, a click on a bundle
 * zooms into it, and the own date range writes the page parameters.
 */
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';

const i18nStub = vi.hoisted(() => ({
  t: (k: string, o?: any) => (o && o.defaultValue ? String(o.defaultValue).replace('{{count}}', o.count) : k),
  i18n: { language: 'en' }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => i18nStub }));
const rowsByQuery = vi.hoisted(() => ({}) as Record<string, any[]>);
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name?: string) => ({
    exists: !!name && name in rowsByQuery,
    data: (name && rowsByQuery[name]) || [],
    loading: false,
    error: null,
    truncated: false
  }),
  usePageQueryNames: () => Object.keys(rowsByQuery)
}));
const params = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock('../../../utils/pageParams', () => ({ setPageParam: params.set }));

import { EventTimelineComponent } from '../EventTimelineComponent';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 });
});

const H = 3_600_000,
  base = Date.UTC(2026, 6, 27, 6);
rowsByQuery.events = [
  { id: 'a', t: new Date(base).toISOString(), amount: 29.96, status: 'Completed' },
  { id: 'b', t: new Date(base + 30 * H).toISOString(), amount: 12.4, status: 'Pending' },
  ...Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, t: new Date(base + 100 * H + i * 60_000).toISOString(), amount: 100 + i, status: 'Blocked' }))
];
const component = (extra: any = {}) =>
  ({
    id: 'tl',
    type: 'eventtimeline',
    content: 'Timeline',
    properties: {
      queryName: 'events',
      timeField: 't',
      labelField: 'amount',
      labelFormat: 'currency',
      currency: 'USD',
      colorField: 'status',
      idField: 'id',
      maxLabelRows: '3',
      fromParam: 'from',
      toParam: 'to',
      ...extra
    }
  }) as any;

test('pins, legend with counts, and dense stretches bundled into a clickable cluster', () => {
  const r = render(<EventTimelineComponent component={component()} editMode={false} />);
  expect(r.container.querySelectorAll('[data-pin]').length).toBeGreaterThan(2);
  expect(r.getByText('US$29.96')).toBeTruthy();
  expect(r.getByRole('button', { name: /Blocked/ })).toBeTruthy();
  const cluster = r.container.querySelector('[data-pin^="cluster:"]');
  expect(cluster).not.toBeNull();
  const before = r.container.querySelector('[data-range-caption]')!.textContent;
  act(() => {
    fireEvent.click(cluster!);
  });
  // zoomed into the bundle: the range now starts on the burst's day
  expect(r.container.querySelector('[data-range-caption]')!.textContent).not.toBe(before);
});

test('the legend hides a category, a pin click selects its row for the page', () => {
  const selected = vi.fn();
  document.addEventListener('row-selected', selected);
  const r = render(<EventTimelineComponent component={component()} editMode={false} />);
  act(() => {
    fireEvent.click(r.getByRole('button', { name: /Blocked/ }));
  });
  expect(r.container.querySelector('[data-pin^="cluster:"]')).toBeNull();
  act(() => {
    fireEvent.click(r.getByText('US$12.40'));
  });
  expect(selected).toHaveBeenCalled();
  expect((selected.mock.calls[0][0] as CustomEvent).detail.data.id).toBe('b');
  document.removeEventListener('row-selected', selected);
});

test('the range picker: one button, a preset counted back from the last event day writes the configured page parameters', () => {
  const r = render(<EventTimelineComponent component={component()} editMode={false} />);
  // no from / to / days triplet any more
  expect(r.container.querySelector('input[type="number"]')).toBeNull();
  act(() => {
    fireEvent.click(r.getByRole('button', { name: /^Time range:/ }));
  });
  act(() => {
    fireEvent.click(r.container.querySelector('[data-range-preset="7"]')!);
  });
  expect(r.container.querySelector('[data-range-caption]')!.textContent).toBe('Last {{count}} days'.replace('{{count}}', '7'));
  expect(params.set).toHaveBeenCalledWith('from', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  expect(params.set).toHaveBeenCalledWith('to', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  // the last event's day is the end: 7 days back
  const from = params.set.mock.calls.filter((c: any[]) => c[0] === 'from').at(-1)![1];
  const to = params.set.mock.calls.filter((c: any[]) => c[0] === 'to').at(-1)![1];
  expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBe(6);
});

test('the range picker: a custom range needs a valid from/until pair', () => {
  const r = render(<EventTimelineComponent component={component()} editMode={false} />);
  act(() => {
    fireEvent.click(r.getByRole('button', { name: /^Time range:/ }));
  });
  act(() => {
    fireEvent.click(r.container.querySelector('[data-range-preset="custom"]')!);
  });
  const [from, until] = Array.from(r.container.querySelectorAll('.apb-vtb__dates input')) as HTMLInputElement[];
  act(() => {
    fireEvent.change(from, { target: { value: '2026-07-29' } });
    fireEvent.change(until, { target: { value: '2026-07-28' } });
  });
  expect((r.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
  act(() => {
    fireEvent.change(until, { target: { value: '2026-07-30' } });
  });
  act(() => {
    fireEvent.click(r.getByRole('button', { name: 'Apply' }));
  });
  expect(params.set).toHaveBeenCalledWith('from', '2026-07-29');
  expect(params.set).toHaveBeenCalledWith('to', '2026-07-30');
});

test('the editor shows sample events when the query has no rows yet', () => {
  const r = render(<EventTimelineComponent component={component({ queryName: 'missing' })} editMode />);
  expect(r.container.querySelectorAll('[data-pin]').length).toBeGreaterThan(0);
  expect(r.getByText(/Sample data/)).toBeTruthy();
});
