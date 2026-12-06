import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { HeatmapComponent } from '../HeatmapComponent';
import { getVizTheme } from '../../../viz/theme';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) =>
  String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(o?.[name] ?? '')), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../../vizkit/useChartBoxSize', () => ({ useChartBoxSize: () => ({ ref: () => {}, size: { w: 640, h: 320 } }) }));
afterEach(cleanup);

const draw = (valueFormat?: string) => {
  query.data = [
    { day: 'Mon', line: 'A', share: 0.354 },
    { day: 'Tue', line: 'A', share: 0.5 }
  ];
  const { container } = render(<HeatmapComponent component={{ id: 'h', type: 'heatmap', content: 'Shares', properties: {
    queryName: 'q', xField: 'day', yField: 'line', valueField: 'share', agg: 'sum', ...(valueFormat ? { valueFormat } : {}) } } as any} editMode={false} />);
  return Array.from(container.querySelectorAll('svg text')).map(n => n.textContent);
};

it('labels cells in the configured number format', () => {
  expect(draw('percent:0')).toEqual(expect.arrayContaining(['35%', '50%']));
});

it('without a format the values stay as delivered', () => {
  expect(draw()).toEqual(expect.arrayContaining(['0.35']));
});
