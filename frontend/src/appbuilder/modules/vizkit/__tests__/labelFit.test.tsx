/**
 * A label column sized for six characters held only five: 6 × 6.6 / 6.6 is 5.999… in floating point and floored to 5,
 * so every six-character label ("MC-012") was cut.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { charsThatFit, shortenLabel } from '../labelFit';
import { HeatmapComponent } from '../../heatmap/HeatmapComponent';
import { StateTimelineComponent } from '../../statetimeline/StateTimelineComponent';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../useChartBoxSize', () => ({ useChartBoxSize: () => ({ ref: () => {}, size: { w: 600, h: 300 } }) }));
afterEach(cleanup);

const CHAR_W = 11 * 0.6;
const svgTexts = (container: HTMLElement) => Array.from(container.querySelectorAll('svg text')).map(n => n.textContent);

test('a width of n characters holds n characters', () => {
  for (let n = 1; n <= 30; n += 1) expect(charsThatFit(n * CHAR_W, CHAR_W)).toBe(n);
  expect(charsThatFit(6 * CHAR_W - 1, CHAR_W)).toBe(5);
  expect(charsThatFit(-4, CHAR_W)).toBe(0);
  expect(shortenLabel('Machine 12', 6)).toBe('Machi…');
});

test('the heatmap keeps six-character row labels whole', () => {
  query.data = ['MC-010', 'MC-011', 'MC-012'].flatMap(machine => ['Mon', 'Tue'].map(day => ({ machine, day, n: 1 })));
  const { container } = render(
    <HeatmapComponent
      component={{ id: 'h', type: 'heatmap', properties: { queryName: 'q', xField: 'day', yField: 'machine', valueField: 'n', agg: 'sum' } } as any}
      editMode={false}
    />
  );
  expect(svgTexts(container)).toEqual(expect.arrayContaining(['MC-010', 'MC-011', 'MC-012']));
});

test('the state timeline keeps six-character track labels whole', () => {
  query.data = ['MC-010', 'MC-012'].flatMap(machine => [
    { machine, status: 'Running', ts: '2026-07-30T08:00:00' },
    { machine, status: 'Idle', ts: '2026-07-30T09:00:00' }
  ]);
  const { container } = render(
    <StateTimelineComponent
      component={{ id: 's', type: 'statetimeline', properties: { queryName: 'q', entityField: 'machine', stateField: 'status', timeField: 'ts' } } as any}
      editMode={false}
    />
  );
  expect(svgTexts(container)).toEqual(expect.arrayContaining(['MC-010', 'MC-012']));
});
