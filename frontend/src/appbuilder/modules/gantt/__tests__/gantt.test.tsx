/**
 * Gantt: rows -> lanes/rows/bars, open bars, ticks, chart answer (x, group,
 * min/max metrics), click event, empty state. Invented data.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { GanttComponent } from '../GanttComponent';
import { buildGantt, timeTicks } from '../ganttModel';
import { CHART_POINT_EVENT } from '../../chart/pointClick';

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
vi.mock('../../vizkit/useBoxSize', () => ({ useBoxSize: () => ({ ref: () => {}, node: null, size: { w: 700, h: 300 } }) }));

const ROWS = [
  { id: 'C1', team: 'B', s: '2026-11-01T08:00:00', e: '2026-11-02T08:00:00' },
  { id: 'C2', team: 'A', s: '2026-11-01T10:00:00', e: '2026-11-01T12:00:00' },
  { id: 'C2', team: 'A', s: '2026-11-03T10:00:00', e: '2026-11-03T12:00:00' },
  { id: 'C3', team: 'A', s: '2026-11-02T10:00:00', e: null },
  { id: 'C4', team: 'A', s: 'kaputt', e: null }
];
const NOW = new Date('2026-11-04T00:00:00').getTime();

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <GanttComponent
      component={{ id: 'g1', type: 'gantt', content: 'Deadlines', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={9}
    />
  ).container;
};

describe('gantt model', () => {
  it('groups bars into lanes and rows, keeps open bars open to now, skips unreadable starts', () => {
    const m = buildGantt(ROWS, { labelField: 'id', startField: 's', endField: 'e', laneField: 'team', now: NOW });
    expect(m.lanes.map(l => l.name)).toEqual(['A', 'B']);
    expect(m.lanes[0].rows.map(r => [r.label, r.bars.length])).toEqual([
      ['C2', 2],
      ['C3', 1]
    ]);
    const open = m.lanes[0].rows[1].bars[0];
    expect(open.open).toBe(true);
    expect(open.end).toBe(NOW);
    expect(m.skipped).toBe(1);
    expect(m.bars).toBe(4);
  });

  it('places ticks on local midnights for day steps', () => {
    const ticks = timeTicks(new Date('2026-11-01T05:00:00').getTime(), new Date('2026-11-08T05:00:00').getTime(), 8);
    expect(ticks.length).toBeGreaterThan(3);
    ticks.forEach(tk => expect(new Date(tk).getHours()).toBe(0));
  });
});

describe('gantt widget', () => {
  it('reads label, lane, start and end from a chart answer (x, group, min/max metrics)', () => {
    const chart = {
      columns: [
        { name: 'ticket_id', role: 'x' },
        { name: 'team', role: 'group' },
        { name: 'm1', role: 'metric', label: 'Opened' },
        { name: 'm2', role: 'metric', label: 'Deadline' }
      ]
    };
    draw({}, [{ ticket_id: 'K9', team: 'North', m1: '2026-11-01T08:00:00', m2: '2026-11-02T08:00:00' }], chart);
    expect(screen.getByText('North')).toBeInTheDocument();
    expect(screen.getByText('K9')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByText('Opened')).toBeInTheDocument();
  });

  it('draws an open bar lighter with an open end', () => {
    const c = draw({ labelField: 'id', startField: 's', endField: 'e' }, [
      { id: 'X', s: '2026-11-02T10:00:00', e: null },
      { id: 'Y', s: '2026-11-01T10:00:00', e: '2026-11-02T10:00:00' }
    ]);
    const bars = Array.from(c.querySelectorAll('svg[data-export="chart"] rect[fill-opacity]'));
    expect(bars.map(b => b.getAttribute('fill-opacity')).sort()).toEqual(['0.45', '1']);
  });

  it('emits label as x and lane as group on a bar click', () => {
    const seen: any[] = [];
    const on = (e: any) => seen.push(e.detail);
    document.addEventListener(CHART_POINT_EVENT, on);
    draw({ labelField: 'id', startField: 's', endField: 'e', laneField: 'team', pointClick: 'drill' }, ROWS.slice(0, 1));
    fireEvent.click(screen.getAllByRole('button').find(b => /^C1:/.test(b.getAttribute('aria-label') || ''))!);
    document.removeEventListener(CHART_POINT_EVENT, on);
    expect(seen[0]).toMatchObject({ intent: 'drill', point: { x: 'C1', groups: { team: 'B' } }, chartType: 'gantt' });
  });

  it('names a missing start column', () => {
    draw({}, [{ a: 1 }]);
    expect(screen.getByText('No start column (startField) configured')).toBeInTheDocument();
  });
});
