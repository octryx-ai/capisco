/**
 * The state timeline coloured by state only. A colorField now colours segments by a number (sequential scale), and a
 * value change within one state starts a new segment.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { buildStateModel } from '../stateModel';
import { StateTimelineComponent } from '../StateTimelineComponent';
import { getVizTheme } from '../../../viz/theme';
import { sequentialStep } from '../../../viz';

const { query } = vi.hoisted(() => ({ query: { data: [] as any[], exists: true, loading: false, error: null } }));
vi.mock('../../../hooks/usePageData', () => ({ usePageQuery: () => query, usePageQueryNames: () => ['q'] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k), i18n: { language: 'en' } }) }));
vi.mock('../../../viz/useVizTheme', () => ({ useVizTheme: () => getVizTheme('light') }));
vi.mock('../../vizkit/useChartBoxSize', () => ({ useChartBoxSize: () => ({ ref: () => {}, size: { w: 600, h: 200 } }) }));
afterEach(cleanup);

const ROWS = [
  { machine: 'M1', status: 'Running', ts: '2026-07-30T08:00:00', load: 40 },
  { machine: 'M1', status: 'Running', ts: '2026-07-30T09:00:00', load: 90 },
  { machine: 'M1', status: 'Running', ts: '2026-07-30T10:00:00', load: 90 },
  { machine: 'M1', status: 'Idle', ts: '2026-07-30T11:00:00', load: null }
];
const fields = { entityField: 'machine', stateField: 'status', timeField: 'ts', markerField: '', detailField: '', colorField: '', maxTracks: 20 };

test('segments split on a value change only with a colour field', () => {
  expect(buildStateModel(ROWS, fields).segments.map(s => s.state)).toEqual(['Running', 'Idle']);
  const model = buildStateModel(ROWS, { ...fields, colorField: 'load' });
  expect(model.segments.map(s => [s.state, s.value])).toEqual([
    ['Running', 40],
    ['Running', 90],
    ['Idle', null]
  ]);
  expect(model.range).toEqual({ lo: 40, hi: 90 });
});

test('segment fills follow the value scale', () => {
  query.data = ROWS;
  const theme = getVizTheme('light');
  const { container } = render(
    <StateTimelineComponent
      component={{ id: 's', type: 'statetimeline', properties: { queryName: 'q', entityField: 'machine', stateField: 'status', timeField: 'ts', colorField: 'load' } } as any}
      editMode={false}
    />
  );
  const fills = Array.from(container.querySelectorAll('svg rect')).map(r => r.getAttribute('fill'));
  expect(fills).toEqual([sequentialStep(theme, 0), sequentialStep(theme, 1), theme.deemphasis]);
});
