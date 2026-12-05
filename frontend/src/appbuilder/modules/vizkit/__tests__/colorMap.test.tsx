/**
 * Scatter and histogram coloured their groups by alphabetical slot, so "Scrap" could be green on one page and red on
 * the next. A colorMap now pins a colour (or status token) per group value.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { pinnedColor } from '../colors';
import { textMap } from '../options';
import { ScatterComponent } from '../../scatter/ScatterComponent';
import { HistogramComponent } from '../../histogram/HistogramComponent';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../useChartBoxSize', () => ({ useChartBoxSize: () => ({ ref: () => {}, size: { w: 600, h: 300 } }) }));
afterEach(cleanup);

const theme = getVizTheme('light');
const COLORS = JSON.stringify({ Scrap: 'critical', Good: '#123456' });
const ROWS = [
  { quality: 'Good', x: 1, y: 2 },
  { quality: 'Scrap', x: 2, y: 3 },
  { quality: 'Rework', x: 3, y: 1 }
];
const fillsOf = (container: HTMLElement, selector: string) => new Set(Array.from(container.querySelectorAll(selector)).map(n => n.getAttribute('fill')));

test('a colour map resolves status tokens and CSS colours; unknown values stay unpinned', () => {
  const map = textMap(COLORS);
  expect(pinnedColor(theme, map, 'Scrap')).toBe(theme.status.critical);
  expect(pinnedColor(theme, map, 'Good')).toBe('#123456');
  expect(pinnedColor(theme, map, 'Rework')).toBeUndefined();
  expect(textMap('{broken')).toEqual({});
});

test('scatter points take the pinned colour of their group', () => {
  query.data = ROWS;
  const { container } = render(
    <ScatterComponent
      component={{ id: 's', type: 'scatter', properties: { queryName: 'q', xField: 'x', yField: 'y', seriesField: 'quality', colorMap: COLORS } } as any}
      editMode={false}
    />
  );
  const fills = fillsOf(container, 'svg circle');
  expect(fills.has(theme.status.critical)).toBe(true);
  expect(fills.has('#123456')).toBe(true);
});

test('histogram bars take the pinned colour of their group', () => {
  query.data = ROWS.flatMap(r => [r, { ...r, x: r.x + 0.5 }]);
  const { container } = render(
    <HistogramComponent
      component={{ id: 'h', type: 'histogram', properties: { queryName: 'q', valueField: 'x', groupField: 'quality', colorMap: COLORS } } as any}
      editMode={false}
    />
  );
  const fills = fillsOf(container, 'svg path');
  expect(fills.has(theme.status.critical)).toBe(true);
  expect(fills.has('#123456')).toBe(true);
});
