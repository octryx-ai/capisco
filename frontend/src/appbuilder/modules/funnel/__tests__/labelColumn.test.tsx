/**
 * Long stage names ran over the value column: the name sat behind the bar without a width of its own. Names now get
 * their own column that wraps; the funnel also measures its box once the data arrived (it measured at mount only).
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { FunnelComponent, labelColumnWidth } from '../FunnelComponent';

const { query } = vi.hoisted(() => ({ query: { exists: true, loading: true, error: null, truncated: false, data: [] as any[] } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query }));

const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 600 }));
afterAll(() => width && Object.defineProperty(HTMLElement.prototype, 'clientWidth', width));
afterEach(cleanup);

test('the label column fits the longest name up to 40 % of the width, or the configured width', () => {
  expect(labelColumnWidth(['Opened', 'Paid'], 600, '')).toBeLessThan(80);
  expect(labelColumnWidth(['Waiting for the second quality approval'], 600, undefined)).toBe(240);
  expect(labelColumnWidth(['Short'], 600, '150')).toBe(150);
});

test('long names sit in their own wrapping column left of the bars', () => {
  const funnel = () => (
    <FunnelComponent editMode={false} component={{ id: 'f', type: 'funnel', content: 'Path', properties: { queryName: 'q', labelField: 'stage', valueField: 'n' } } as any} />
  );
  const { rerender } = render(funnel());
  query.loading = false;
  query.data = [
    { stage: 'Received', n: 120 },
    { stage: 'Waiting for the second quality approval', n: 80 }
  ];
  rerender(funnel());
  const label = screen.getByTitle('Waiting for the second quality approval');
  expect(label.style.width).toBe('240px');
  expect(label.style.overflowWrap).toBe('anywhere');
  const bar = label.nextElementSibling as HTMLElement;
  expect(Number.parseFloat(bar.style.width)).toBeGreaterThan(0);
  expect(Number.parseFloat(bar.style.width) + 240 + 190 + 20).toBeLessThanOrEqual(600);
});
