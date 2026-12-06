/** A page link opens from a state segment as well, not only from a dot in the events display. */
import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { StateTimelineComponent } from '../StateTimelineComponent';
import { getVizTheme } from '../../../viz/theme';

const { query, navigate } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null }, navigate: vi.fn() }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../../vizkit/useChartBoxSize', () => ({ useChartBoxSize: () => ({ ref: () => {}, size: { w: 600, h: 200 } }) }));
vi.mock('../../../hooks/useOptionalNavigate', () => ({ useOptionalNavigate: () => navigate }));
afterEach(cleanup);

test('a click on a segment opens the linked page with the segment row', () => {
  query.data = [
    { machine: 'M1', status: 'Running', ts: '2026-07-30T08:00:00' },
    { machine: 'M1', status: 'Idle', ts: '2026-07-30T11:00:00' }
  ];
  const { container } = render(
    <StateTimelineComponent
      component={{ id: 'st', type: 'statetimeline', content: 'States', properties: { queryName: 'q', entityField: 'machine', stateField: 'status',
        timeField: 'ts', link: JSON.stringify({ pageId: 7, params: { machine: 'machine' } }) } } as any}
      editMode={false}
    />
  );
  const segment = container.querySelector('rect[rx="2"]') as SVGRectElement;
  expect(segment.style.cursor).toBe('pointer');
  fireEvent.click(segment);
  expect(navigate).toHaveBeenCalledWith('/appbuilder/7/view?machine=M1');
});
