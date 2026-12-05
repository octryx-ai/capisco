/**
 * A 118px KPI tile left its sparkline only 8px, so the line silently disappeared; tiles without a trend pushed their
 * value to the bottom. Short tiles now tighten the gaps instead, every value sits at the top, and the absolute change
 * can be left out.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { BigNumberComponent } from '../BigNumberComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import { ROOMY_SPACING, TIGHT_SPACING, bigNumberSpacing } from '../bigNumberSpacing';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {}, presentationLoading: false }) }));

const ROWS = [
  { day: '2026-03-01', n: 400 },
  { day: '2026-03-02', n: 380 },
  { day: '2026-03-03', n: 420 },
  { day: '2026-03-04', n: 500 }
];

/** Body of a 118px tile: 118 - 2 x 10 padding - 2 border - 30 header = 66px; the sparkline gets what is left. */
const heights: Record<string, number> = { 'bignumber-body': 66, 'trend-sparkline': 23 };
const descriptors = ['clientWidth', 'clientHeight'].map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 160 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return heights[this.dataset?.testid || ''] ?? 0;
    }
  });
});
afterAll(() => descriptors.forEach(([key, d]) => d && Object.defineProperty(HTMLElement.prototype, key, d)));
afterEach(cleanup);

const tile = (properties: Record<string, any>) => (
  <PageQueryOverrideContext.Provider value={{ q: { data: ROWS, isLoading: false, error: null, lastRun: 'now' } as any }}>
    <BigNumberComponent editMode={false} component={{ id: 'b', type: 'bignumber', content: 'Orders', properties: { queryName: 'q', ...properties } } as any} />
  </PageQueryOverrideContext.Provider>
);

test('a 118px tile tightens the gaps so the sparkline keeps a readable height', () => {
  expect(bigNumberSpacing(66, true)).toEqual(TIGHT_SPACING);
  expect(bigNumberSpacing(130, true)).toEqual(ROOMY_SPACING);
  expect(bigNumberSpacing(66, false)).toEqual(ROOMY_SPACING);

  const { container } = render(tile({ valueField: 'n', trendField: 'n', timeField: 'day' }));
  const spark = screen.getByTestId('trend-sparkline');
  expect(spark.style.marginTop).toBe('2px');
  expect(container.querySelector('svg[aria-label="History"]')?.getAttribute('height')).toBe('23');
});

test('values sit at the top with and without a trend', () => {
  render(tile({ valueField: 'n' }));
  const body = screen.getByTestId('bignumber-body');
  expect(body.style.justifyContent).toBe('');
  cleanup();
  render(tile({ valueField: 'n', trendField: 'n', timeField: 'day' }));
  expect(screen.getByTestId('bignumber-body').style.justifyContent).toBe('');
});

test('showAbsoluteDelta false keeps only the percentage change', () => {
  const { container, unmount } = render(tile({ valueField: 'n', trendField: 'n', timeField: 'day', showSparkline: 'false' }));
  expect(container.textContent).toContain('(-20)');
  unmount();
  const hidden = render(tile({ valueField: 'n', trendField: 'n', timeField: 'day', showSparkline: 'false', showAbsoluteDelta: 'false' }));
  expect(hidden.container.textContent).not.toContain('(-20)');
  expect(hidden.container.textContent).toContain('-4.8%');
});
