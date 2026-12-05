/**
 * A sunburst or partition in a tile without a fixed height must still get a drawing area: the tile grows with its
 * content, so a flexible drawing collapsed to nothing and only the legend showed.
 */
import React, { createRef } from 'react';
import { render } from '@testing-library/react';
import { SunburstComponent } from '../../sunburst/SunburstComponent';
import { PartitionComponent } from '../../partition/PartitionComponent';
import { FlowHeightProvider } from '../../../components/canvas/flowSizing';
import { DEFAULT_PLOT_HEIGHT, plotHeightOf } from '../../vizkit/plotHeight';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => (o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? '')),
    i18n: { language: 'en', resolvedLanguage: 'en' }
  })
}));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: [
      { site_name: 'North', line: 'L1 Press', asset_id: 'A-1', open_alerts: 3 },
      { site_name: 'North', line: 'L2 Paint', asset_id: 'A-2', open_alerts: 1 },
      { site_name: 'South', line: 'L3 Weld', asset_id: 'A-3', open_alerts: 2 }
    ],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false
  }),
  usePageQueryNames: () => []
}));
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 400, h: 300 } }) }));

const hierarchy = (properties: Record<string, unknown> = {}) => ({
  id: 'ov-hierarchy',
  type: 'sunburst',
  content: 'Plant hierarchy',
  properties: { queryName: 'hierarchy', levelFields: 'site_name,line,asset_id', valueField: 'open_alerts', colorScheme: 'position', ...properties }
});

const plotOf = (C: React.FC<any>, fixed: boolean, properties?: Record<string, unknown>) => {
  const { container } = render(
    <FlowHeightProvider value={{ ref: createRef<HTMLDivElement>(), fixed }}>
      <C component={hierarchy(properties)} editMode={false} pageId={1} />
    </FlowHeightProvider>
  );
  return container.querySelector('svg[data-export="chart"]')!.parentElement as HTMLElement;
};

describe.each([
  ['sunburst', SunburstComponent],
  ['partition', PartitionComponent]
] as const)('%s', (_type, C) => {
  it('keeps a drawing height in a tile that grows with its content', () => {
    expect(plotOf(C, false).style.minHeight).toBe(`${DEFAULT_PLOT_HEIGHT}px`);
    expect(plotOf(C, false, { chartHeight: '360' }).style.minHeight).toBe('360px');
  });

  it('fills a tile with a fixed height', () => {
    expect(plotOf(C, true).style.minHeight).toBe('0px');
  });
});

test('implausible heights fall back to the default', () => {
  expect(plotHeightOf('')).toBe(DEFAULT_PLOT_HEIGHT);
  expect(plotHeightOf('12')).toBe(DEFAULT_PLOT_HEIGHT);
  expect(plotHeightOf(320.4)).toBe(320);
});
