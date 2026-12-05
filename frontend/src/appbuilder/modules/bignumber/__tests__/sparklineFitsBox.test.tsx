/**
 * The sparkline was drawn 48px high whatever room the tile had left, so in a short fixed-height KPI tile the line and
 * the end dot ran over the bottom border and were cut. It now draws inside its measured box, also in the stat tile.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { BigNumberComponent } from '../BigNumberComponent';
import { StatComponent } from '../../stat/StatComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import { MARKS } from '../../../viz';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {}, presentationLoading: false }) }));

const ROWS = [
  { day: '2026-03-01', n: 410 },
  { day: '2026-03-02', n: 120 },
  { day: '2026-03-03', n: 395 },
  { day: '2026-03-04', n: 980 }
];

// jsdom has no layout: the sparkline box reports the size a real tile would leave it
const box = { w: 171, h: 48 };
const descriptors = ['clientWidth', 'clientHeight'].map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => box.w });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => box.h });
});
afterAll(() => descriptors.forEach(([key, d]) => d && Object.defineProperty(HTMLElement.prototype, key, d)));
afterEach(cleanup);

const withRows = (node: React.ReactElement) => (
  <PageQueryOverrideContext.Provider value={{ q: { data: ROWS, isLoading: false, error: null, lastRun: 'now' } as any }}>{node}</PageQueryOverrideContext.Provider>
);
const bigNumber = () =>
  withRows(
    <BigNumberComponent
      editMode={false}
      component={{ id: 'b', type: 'bignumber', content: '', properties: { queryName: 'q', valueField: 'n', trendField: 'n', timeField: 'day' } } as any}
    />
  );
const stat = () =>
  withRows(<StatComponent editMode={false} component={{ id: 's', type: 'stat', properties: { queryName: 'q', valueField: 'n', historyField: 'n', timeField: 'day' } } as any} />);

/** Every vertex of the line and the end dot including its outline stay inside the svg, the svg inside the box. */
const expectInsideBox = (container: HTMLElement) => {
  const svg = container.querySelector('svg[aria-label="History"]')!;
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  expect(width).toBeLessThanOrEqual(box.w);
  expect(height).toBeLessThanOrEqual(box.h);
  const points = svg
    .querySelector('path')!
    .getAttribute('d')!
    .split(/[ML]/)
    .filter(Boolean)
    .map(p => p.trim().split(' ').map(Number));
  expect(points).toHaveLength(ROWS.length);
  const half = MARKS.lineWidth / 2;
  points.forEach(([x, y]) => {
    expect(x - half).toBeGreaterThanOrEqual(0);
    expect(x + half).toBeLessThanOrEqual(width);
    expect(y - half).toBeGreaterThanOrEqual(0);
    expect(y + half).toBeLessThanOrEqual(height);
  });
  const dot = svg.querySelector('circle')!;
  const reach = Number(dot.getAttribute('r')) + Number(dot.getAttribute('stroke-width')) / 2;
  const [cx, cy] = [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))];
  // a small inner margin around the dot, not flush with the edge
  expect(cx + reach).toBeLessThan(width);
  expect(cy - reach).toBeGreaterThan(0);
  expect(cy + reach).toBeLessThan(height);
  expect([cx, cy]).toEqual(points[points.length - 1]);
};

describe.each([
  ['bignumber', bigNumber],
  ['stat', stat]
])('%s sparkline', (_name, tile) => {
  test('in a box with full room the line is 48px high and inside the box', () => {
    Object.assign(box, { w: 171, h: 48 });
    const { container } = render(tile());
    expect(container.querySelector('svg[aria-label="History"]')?.getAttribute('height')).toBe('48');
    expectInsideBox(container);
  });

  test('in a short fixed-height tile the line shrinks to the room that is left', () => {
    Object.assign(box, { w: 150, h: 26 });
    const { container } = render(tile());
    expect(container.querySelector('svg[aria-label="History"]')?.getAttribute('height')).toBe('26');
    expectInsideBox(container);
  });

  test('without room for a readable line it is left out instead of cut off', () => {
    Object.assign(box, { w: 150, h: 8 });
    const { container } = render(tile());
    expect(container.querySelector('[data-testid="trend-sparkline"]')).not.toBeNull();
    expect(container.querySelector('svg[aria-label="History"]')).toBeNull();
  });

  test('the box may shrink below 48px but never asks for more', () => {
    const { container } = render(tile());
    const style = (container.querySelector('[data-testid="trend-sparkline"]') as HTMLElement).style;
    expect(style.height).toBe('48px');
    expect(style.minHeight).toBe('0px');
    expect(style.flexShrink).toBe('1');
    expect(style.overflow).toBe('hidden');
  });
});
