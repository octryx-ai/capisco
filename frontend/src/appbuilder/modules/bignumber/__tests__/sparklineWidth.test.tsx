/**
 * The sparkline measured its box once at mount, while the tile still showed "Loading…" and the box did not exist, so
 * the width stayed 0 and no line was ever drawn. It now measures the box when it appears.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { BigNumberComponent } from '../BigNumberComponent';

const { query } = vi.hoisted(() => ({ query: { exists: true, loading: true, error: null, truncated: false, data: [] as any[] } }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {}, presentationLoading: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query }));

// jsdom has no layout: the sparkline box reports a laid-out size
const size: Record<string, number> = { clientWidth: 171, clientHeight: 48 };
const descriptors = Object.keys(size).map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
beforeAll(() => Object.keys(size).forEach(key => Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => size[key] })));
afterAll(() => descriptors.forEach(([key, d]) => d && Object.defineProperty(HTMLElement.prototype, key, d)));
afterEach(cleanup);

const tile = () => (
  <BigNumberComponent
    editMode={false}
    component={{ id: 'm', type: 'bignumber', content: '', properties: { queryName: 'q', valueField: 'n', trendField: 'n', timeField: 'day' } } as any}
  />
);

test('the sparkline draws once the data arrived after loading', () => {
  const { container, rerender } = render(tile());
  expect(container.querySelector('svg[aria-label="History"]')).toBeNull();
  query.loading = false;
  query.data = [
    { day: '2026-01-01', n: 4 },
    { day: '2026-01-02', n: 7 },
    { day: '2026-01-03', n: 5 }
  ];
  rerender(tile());
  const path = container.querySelector('svg[aria-label="History"] path');
  expect(path?.getAttribute('d')).toMatch(/^M[\d.]+ [\d.]+ L/);
  expect(container.querySelector('svg[aria-label="History"]')?.getAttribute('width')).toBe('171');
});
