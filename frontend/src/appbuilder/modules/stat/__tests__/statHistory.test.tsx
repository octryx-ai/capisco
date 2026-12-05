/**
 * A KPI tile next to a bignumber looked different: no subtitle, no sparkline. Both now take a description and a
 * history column drawn by the same sparkline.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { StatComponent } from '../StatComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));

// jsdom has no layout: the sparkline box reports a laid-out size
const size: Record<string, number> = { clientWidth: 160, clientHeight: 48 };
const descriptors = Object.keys(size).map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
beforeAll(() => Object.keys(size).forEach(key => Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => size[key] })));
afterAll(() => descriptors.forEach(([key, d]) => d && Object.defineProperty(HTMLElement.prototype, key, d)));
afterEach(cleanup);

const DAYS = [
  { day: '2026-03-03', output: 410 },
  { day: '2026-03-01', output: 380 },
  { day: '2026-03-02', output: 395 }
];

const tile = (properties: Record<string, unknown>) => (
  <PageQueryOverrideContext.Provider value={{ output: { data: DAYS, isLoading: false, error: null, lastRun: 'now' } as any }}>
    <StatComponent
      component={{ id: 's', type: 'stat', properties: { queryName: 'output', valueField: 'output', label: 'Output', ...properties } } as any}
      editMode={false}
    />
  </PageQueryOverrideContext.Provider>
);

test('a history column draws a sparkline in time order and the description shows under the label', () => {
  const { container } = render(tile({ historyField: 'output', timeField: 'day', description: 'Last 3 days' }));
  expect(screen.getByText('Last 3 days')).toBeTruthy();
  const path = container.querySelector('svg[aria-label="History"] path')!.getAttribute('d')!;
  const ys = path.split(/[ML]/).filter(Boolean).map(p => Number(p.trim().split(' ')[1]));
  expect(ys).toHaveLength(3);
  expect(ys[0]).toBeGreaterThan(ys[1]);
  expect(ys[1]).toBeGreaterThan(ys[2]);
});

test('without a history column or with showSparkline false there is no sparkline', () => {
  const { container, unmount } = render(tile({}));
  expect(container.querySelector('svg[aria-label="History"]')).toBeNull();
  unmount();
  const hidden = render(tile({ historyField: 'output', timeField: 'day', showSparkline: 'false' }));
  expect(hidden.container.querySelector('svg[aria-label="History"]')).toBeNull();
});
