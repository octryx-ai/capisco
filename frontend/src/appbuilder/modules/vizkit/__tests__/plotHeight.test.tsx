/**
 * Charts that fill their box collapsed to nothing in a tile without a fixed height (only title and legend showed), as
 * the sunburst did. They now keep a drawing height there (chartHeight, default 280 px).
 */
import React, { createRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { FlowHeightProvider } from '../../../components/canvas/flowSizing';
import { ChordComponent } from '../../chord/ChordComponent';
import { SankeyComponent } from '../../sankey/SankeyComponent';
import { StateTimelineComponent } from '../../statetimeline/StateTimelineComponent';
import { HeatmapComponent } from '../../heatmap/HeatmapComponent';
import { RadarComponent } from '../../radar/RadarComponent';
import { TreemapComponent } from '../../treemap/TreemapComponent';
import { getVizTheme } from '../../../viz/theme';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: false, data: [], loading: false, error: null, row: null, run: () => {}, truncated: false }),
  usePageQueryNames: () => []
}));
afterEach(cleanup);
// recharts' ResponsiveContainer observes its box; jsdom has no ResizeObserver
beforeAll(() => {
  (globalThis as any).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const drawingIn = (C: React.FC<any>, type: string, fixed: boolean, properties: Record<string, unknown> = {}) => {
  const { container } = render(
    <FlowHeightProvider value={{ ref: createRef<HTMLDivElement>(), fixed }}>
      <C component={{ id: type, type, content: type, properties }} editMode pageId={1} />
    </FlowHeightProvider>
  );
  return container;
};

describe.each([
  ['chord', ChordComponent],
  ['sankey', SankeyComponent],
  ['statetimeline', StateTimelineComponent],
  ['heatmap', HeatmapComponent],
  ['radar', RadarComponent],
  ['treemap', TreemapComponent]
] as const)('%s', (type, C) => {
  it('keeps a drawing height in a tile that grows with its content', () => {
    expect(drawingIn(C, type, false).querySelector('[style*="min-height: 280px"]')).not.toBeNull();
    expect(drawingIn(C, type, false, { chartHeight: '360' }).querySelector('[style*="min-height: 360px"]')).not.toBeNull();
  });

  it('leaves a tile with a fixed height to its own size', () => {
    expect(drawingIn(C, type, true).querySelector('[style*="min-height: 280px"]')).toBeNull();
  });
});
