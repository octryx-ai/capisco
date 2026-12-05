/**
 * Right-axis series carried " (right)" in legend, tooltip and table with no way to drop it; markRightAxis 'false'
 * keeps the plain name. Drawn by the real recharts in a fixed-size container.
 */
import React from 'react';
import { render } from '@testing-library/react';
import { ChartComponent } from '../ChartComponent';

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
const rows = vi.hoisted(() => ({ current: [] as any[], events: [] as any[] }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: name === 'events' ? rows.events : name ? rows.current : [],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false
  }),
  usePageQueryNames: () => []
}));
vi.mock('../../../utils/tenants', () => ({ needsTenants: () => false, useTenants: () => {} }));
vi.mock('../../../services/mappingListCache', () => ({ useMappingItems: () => [], findMappingItem: () => undefined }));
vi.mock('recharts', async orig => {
  const real: any = await orig();
  return { ...real, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 560, height: 280 }) };
});

const DAYS = Array.from({ length: 8 }, (_, i) => `2026-10-0${i + 1}T00:00:00`);
const DATA = DAYS.map((day, i) => ({
  day,
  returns: 100 + i * 10,
  returns__band_lo: 90 + i * 8,
  returns__band_hi: 130 + i * 9,
  other: 40 + i,
  limit: i < 4 ? 150 : 170
}));

const draw = (properties: Record<string, any>) => {
  rows.current = DATA;
  return render(
    <ChartComponent
      component={{ id: 'c1', type: 'chart', content: 'Returns', properties: { queryName: 'q', xField: 'day', yFields: 'returns', y2Fields: 'other', ...properties } } as any}
      editMode={false}
      pageId={4}
    />
  );
};

test('a right-axis series is named "(right)" by default', () => {
  const { container } = draw({});
  expect(container.textContent).toContain('other (right)');
});

test("markRightAxis 'false' keeps the plain series name", () => {
  const { container } = draw({ markRightAxis: 'false' });
  expect(container.textContent).not.toContain('(right)');
  expect(container.textContent).toContain('other');
});
