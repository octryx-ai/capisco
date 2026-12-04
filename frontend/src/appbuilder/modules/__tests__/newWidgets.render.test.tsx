/**
 * Render smoke tests for the analytics widgets. A substitute for a browser click-through (headless Chrome
 * is killed by the endpoint protection on this machine): every widget is really MOUNTED in edit mode with
 * its built-in sample data.
 */
import React from 'react';
import { render } from '@testing-library/react';

// jsdom has no ResizeObserver or matchMedia (recharts and Leaflet need them)
beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  if (!window.matchMedia) {
    (window as any).matchMedia = () => ({
      matches: false, addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false
    });
  }
});

// vi.mock instead of jest.mock: only vi.mock is hoisted above the imports -
// with jest.mock a replacement was declared here but rendering still ran
// against the real modules. The return value stays identical, otherwise it
// sits in dependency lists and triggers endless render loops.
const i18nStub = vi.hoisted(() => ({ t: (k: string) => k, i18n: { language: 'de' } }));

vi.mock('react-i18next', () => ({
  useTranslation: () => i18nStub
}));

// Leaflet needs a real layout engine and dies in jsdom (Util.stamp on a null
// container). Its primitives are stubbed - so what is tested is OUR widget
// logic (rows -> markers, colour/size logic, notices), not Leaflet.
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: any) => <div data-testid="map">{children}</div>,
  TileLayer: () => <div data-testid="tiles" />,
  CircleMarker: ({ children }: any) => <div data-testid="marker">{children}</div>,
  Popup: ({ children }: any) => <div>{children}</div>,
  Circle: () => <div data-testid="circle" />,
  Polyline: ({ children, pathOptions }: any) => <div data-testid="segment" data-dash={pathOptions?.dashArray || ''}>{children}</div>,
  Marker: () => <div data-testid="arrow" />,
  Tooltip: ({ children }: any) => <span>{children}</span>,
  useMap: () => ({
    fitBounds: () => {},
    invalidateSize: () => {},
    setView: () => {},
    getContainer: () => (globalThis as any).document.createElement('div')
  })
}));

import { RadarComponent } from '../radar/RadarComponent';
import { TreemapComponent } from '../treemap/TreemapComponent';
import { SparklineComponent } from '../sparkline/SparklineComponent';
import { SankeyComponent } from '../sankey/SankeyComponent';
import { WaterfallComponent } from '../waterfall/WaterfallComponent';
import { StateTimelineComponent } from '../statetimeline/StateTimelineComponent';
import { BoxplotComponent } from '../boxplot/BoxplotComponent';
import { WordcloudComponent } from '../wordcloud/WordcloudComponent';
import { ChordComponent } from '../chord/ChordComponent';
import { ParcoordsComponent } from '../parcoords/ParcoordsComponent';
import { GeomapComponent } from '../geomap/GeomapComponent';
import { ChartComponent } from '../chart/ChartComponent';

const comp = (type: string, properties: Record<string, any> = {}) => ({
  component: { id: `t-${type}`, type, content: `Test ${type}`, properties } as any,
  editMode: true
} as any);

const cases: Array<[string, React.FC<any>, Record<string, any>]> = [
  ['radar', RadarComponent, {}],
  ['treemap', TreemapComponent, {}],
  ['sparkline', SparklineComponent, {}],
  ['sankey', SankeyComponent, {}],
  ['waterfall', WaterfallComponent, {}],
  ['statetimeline', StateTimelineComponent, {}],
  ['boxplot', BoxplotComponent, {}],
  ['wordcloud', WordcloudComponent, {}],
  ['chord', ChordComponent, {}],
  ['parcoords', ParcoordsComponent, {}],
  ['geomap', GeomapComponent, {}],
  // The dual-axis path of the chart widget (ComposedChart + second axis)
  ['chart with y2Fields', ChartComponent, { chartType: 'bar', y2Fields: 'value2', y2ChartType: 'line' }]
];

describe('new widgets render in edit mode without crashing', () => {
  cases.forEach(([name, Component, properties]) => {
    test(name, () => {
      const { container, unmount } = render(<Component {...comp(name, properties)} />);
      expect(container.firstChild).not.toBeNull();
      unmount();
    });
  });
});

describe('geomap route', () => {
  // Sample data (5 cities) ordered by name; "amount" stands in for the speed: the segments into
  // Paris (640) and Warsaw (510) exceed the limit of 500 and are the highlighted, dashed ones.
  test('joins the points in order and marks segments above the speed limit', () => {
    const { getAllByTestId, getAllByText, unmount } = render(<GeomapComponent {...comp('geomap', {
      orderField: 'city', speedField: 'amount', speedLimit: '500', radiusOptions: '50,200'
    })} />);
    const segments = getAllByTestId('segment');
    expect(segments).toHaveLength(4);
    expect(segments.filter((s) => s.getAttribute('data-dash'))).toHaveLength(2);
    expect(getAllByText('50 km')).toHaveLength(1);
    unmount();
  });

  test('without a speed limit no segment is highlighted', () => {
    const { getAllByTestId, unmount } = render(<GeomapComponent {...comp('geomap', {
      orderField: 'city', speedField: 'amount'
    })} />);
    const segments = getAllByTestId('segment');
    expect(segments).toHaveLength(4);
    expect(segments.filter((s) => s.getAttribute('data-dash'))).toHaveLength(0);
    unmount();
  });
});
