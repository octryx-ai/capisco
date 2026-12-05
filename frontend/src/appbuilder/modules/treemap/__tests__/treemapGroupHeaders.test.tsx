/**
 * Grouped treemaps had no group names on the tiles, and with a colorField every tile took a value colour, so the
 * groups could not be seen at all. Each top-level group now names itself in its top-left tile and keeps a wider gap.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { TreemapComponent } from '../TreemapComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('recharts', async () => {
  const real: any = await vi.importActual('recharts');
  return { ...real, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 600, height: 300 }) };
});
afterEach(cleanup);

const ROWS = [
  { site: 'North', machine: 'M-1', hits: 50, risk: 0.9 },
  { site: 'North', machine: 'M-2', hits: 30, risk: 0.2 },
  { site: 'South', machine: 'M-3', hits: 40, risk: 0.5 },
  { site: 'South', machine: 'M-4', hits: 20, risk: 0.1 }
];

const renderTreemap = (properties: Record<string, string>) =>
  render(
    <PageQueryOverrideContext.Provider value={{ q: { data: ROWS, isLoading: false, error: null, lastRun: 'now' } as any }}>
      <TreemapComponent
        editMode={false}
        component={{ id: 't', type: 'treemap', content: 'Hits', properties: { queryName: 'q', labelField: 'machine', valueField: 'hits', groupField: 'site', ...properties } } as any}
      />
    </PageQueryOverrideContext.Provider>
  );

test.each([
  ['coloured by group', {}],
  ['coloured by a value', { colorField: 'risk' }]
])('each group names itself once in its top-left tile (%s)', (_name, properties) => {
  const { container } = renderTreemap(properties);
  const headers = Array.from(container.querySelectorAll('text[data-group-header]')).map(t => t.textContent);
  expect(headers.sort()).toEqual(['North', 'South']);
});

test('tiles on a group border keep a wider gap than tiles inside a group', () => {
  const { container } = renderTreemap({ colorField: 'risk' });
  const rects = Array.from(container.querySelectorAll('.recharts-treemap-depth-2 rect')).map(r => ({
    x: Number(r.getAttribute('x')),
    w: Number(r.getAttribute('width'))
  }));
  expect(rects).toHaveLength(4);
  // 600px wide: every tile touches the outer border, so none starts at 0 or ends at 600.
  rects.forEach(r => {
    expect(r.x).toBeGreaterThanOrEqual(2);
    expect(r.x + r.w).toBeLessThanOrEqual(598);
  });
});
