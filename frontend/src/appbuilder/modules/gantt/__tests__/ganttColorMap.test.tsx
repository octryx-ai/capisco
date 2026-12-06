import React from 'react';
import { render } from '@testing-library/react';
import { GanttComponent } from '../GanttComponent';
import { getVizTheme } from '../../../viz/theme';

const q = vi.hoisted(() => ({ rows: [] as any[] }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en', resolvedLanguage: 'en' } })
}));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({ exists: !!name, data: name ? q.rows : [], loading: false, error: null, row: null, run: () => {}, truncated: false }),
  usePageQueryNames: () => []
}));
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 700, h: 300 } }) }));
beforeAll(() => {
  (global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});

it('colours bars through the colorMap so a status keeps the colour it has elsewhere', () => {
  q.rows = [
    { id: 'W1', status: 'late', s: '2026-11-01T08:00:00', e: '2026-11-02T08:00:00' },
    { id: 'W2', status: 'planned', s: '2026-11-02T08:00:00', e: '2026-11-03T08:00:00' }
  ];
  const { container } = render(
    <GanttComponent
      component={{ id: 'g', type: 'gantt', content: 'Plan', properties: { queryName: 'q', labelField: 'id', startField: 's', endField: 'e',
        colorField: 'status', colorMap: '{"late":"critical","planned":"#526984"}' } } as any}
      editMode={false}
      pageId={3}
    />
  );
  const fills = Array.from(container.querySelectorAll('rect[rx="3"]')).map(r => r.getAttribute('fill'));
  expect(fills).toContain(getVizTheme('light').status.critical);
  expect(fills).toContain('#526984');
});
