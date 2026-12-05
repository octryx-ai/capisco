/**
 * The radar named its areas by raw column name, so pages aliased columns with quoted display names. Columns now read
 * as field labels and seriesLabels sets the text per column or series value.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RadarComponent } from '../RadarComponent';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => (k === 'labels.uptime' ? 'Uptime' : String(o?.defaultValue ?? k)), i18n: { language: 'en' } })
}));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
beforeAll(() => {
  (globalThis as any).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const headers = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  return screen.getAllByRole('columnheader').map(h => h.textContent);
};

test('value columns read as field labels unless seriesLabels names them', () => {
  query.data = ['Speed', 'Quality', 'Availability'].map((axis, i) => ({ axis, line_a: 60 + i, uptime_share: 80 + i }));
  render(
    <RadarComponent
      component={{ id: 'r', type: 'radar', properties: { queryName: 'q', axisField: 'axis', valueFields: 'line_a,uptime_share', seriesLabels: '{"uptime_share":"t:labels.uptime"}' } } as any}
      editMode={false}
    />
  );
  expect(headers()).toEqual(['Axis', 'Line a', 'Uptime']);
});

test('series values of a series field keep their text unless seriesLabels names them', () => {
  query.data = ['Speed', 'Quality', 'Availability'].flatMap(axis => [
    { axis, line: 'L1', score: 3 },
    { axis, line: 'L2', score: 4 }
  ]);
  render(
    <RadarComponent
      component={{ id: 'r', type: 'radar', properties: { queryName: 'q', axisField: 'axis', valueFields: 'score', seriesField: 'line', seriesLabels: '{"L2":"Line two"}' } } as any}
      editMode={false}
    />
  );
  expect(headers()).toEqual(['Axis', 'L1', 'Line two']);
});
