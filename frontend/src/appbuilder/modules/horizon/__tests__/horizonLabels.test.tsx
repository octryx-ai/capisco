/**
 * Horizon labels at small row heights stay inside their own band: the next band's baseline is never struck through.
 */
import React from 'react';
import { render } from '@testing-library/react';
import { HorizonComponent } from '../HorizonComponent';
import { rowLabelMetrics } from '../horizonModel';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => (o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? '')),
    i18n: { language: 'en', resolvedLanguage: 'en' }
  })
}));
const q = vi.hoisted(() => ({ rows: [] as any[], chart: undefined as any }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: name ? q.rows : [],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false,
    chart: name ? q.chart : undefined
  }),
  usePageQueryNames: () => []
}));
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 400, h: 200 } }) }));

const LONG = [
  { h: '2026-11-01T00:00:00', s: 'A', v: 1 },
  { h: '2026-11-01T01:00:00', s: 'A', v: 5 },
  { h: '2026-11-01T02:00:00', s: 'A', v: 9 },
  { h: '2026-11-01T00:00:00', s: 'B', v: 4 },
  { h: '2026-11-01T02:00:00', s: 'B', v: -2 },
  { h: 'never', s: 'B', v: 1 }
];

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <HorizonComponent
      component={{ id: 'hz1', type: 'horizon', content: 'Wall', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={4}
    />
  ).container;
};

describe('horizon labels', () => {
  it('fit the band of their row', () => {
    for (const rowH of [12, 16, 20, 28, 40]) {
      const m = rowLabelMetrics(rowH, 12);
      expect(m.y + m.fontSize / 2).toBeLessThanOrEqual(rowH - 1);
      expect(m.y - m.fontSize / 2).toBeGreaterThanOrEqual(0);
    }
    expect(rowLabelMetrics(40, 12).fontSize).toBe(12);
  });

  it('are clipped to their row when many series share a small height', () => {
    const rows = Array.from({ length: 12 }, (_, i) => [
      { h: '2026-11-01T00:00:00', s: `S${i}`, v: i },
      { h: '2026-11-01T01:00:00', s: `S${i}`, v: i + 2 }
    ]).flat();
    const container = draw({ timeField: 'h', seriesField: 's', valueFields: 'v', rowHeight: '16' }, rows);
    const label = Array.from(container.querySelectorAll('text')).find(n => n.textContent === 'S1')!;
    const clip = label.getAttribute('clip-path')!;
    expect(clip).toMatch(/^url\(#/);
    const rect = container.querySelector(`${clip.slice(4, -1).replace(/:/g, '\\:')} rect`)!;
    expect(Number(label.getAttribute('y')) + Number(label.getAttribute('font-size')) / 2).toBeLessThanOrEqual(Number(rect.getAttribute('height')));
  });
});
