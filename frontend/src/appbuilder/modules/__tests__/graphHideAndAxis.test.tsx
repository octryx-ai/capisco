/**
 * Reusable graph and statetimeline behaviour:
 *  - graph: a legend click hides a whole node type, "hide on click" hides one
 *    node and a chip brings it back - both WITHOUT re-running the layout (the
 *    positions stay); edgeStyleField draws dashed / dotted edges;
 *  - statetimeline: short ranges get distinct, second-precise axis labels
 *    instead of the same minute repeated.
 *
 * cytoscape is the real library, only forced headless (jsdom has no canvas),
 * so what is checked is our widget logic against cytoscape's actual element
 * state: classes, display, positions, line-style.
 */
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';

const i18nStub = vi.hoisted(() => ({ t: (k: string, o?: any) => (o && o.defaultValue) || k, i18n: { language: 'en' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => i18nStub }));

const rowsByQuery = vi.hoisted(() => ({} as Record<string, any[]>));
vi.mock('../../hooks/usePageData', () => ({
  usePageQuery: (name?: string) => ({ exists: !!name && name in rowsByQuery, data: (name && rowsByQuery[name]) || [], loading: false, error: null }),
  usePageQueryNames: () => Object.keys(rowsByQuery)
}));

const instances = vi.hoisted(() => [] as any[]);
vi.mock('cytoscape', async (importOriginal) => {
  const real: any = ((await importOriginal()) as any).default;
  const headless = (opts: any) => {
    const cy = real({ ...opts, container: undefined, headless: true, styleEnabled: true });
    instances.push(cy);
    return cy;
  };
  return { default: headless };
});

import { GraphComponent } from '../graph/GraphComponent';
import { StateTimelineComponent } from '../statetimeline/StateTimelineComponent';
import { timeAxisLabels, timeAxisUnit } from '../statetimeline/timeAxis';

beforeAll(() => {
  (global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 200 });
  if (!window.matchMedia) {
    (window as any).matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  }
});

beforeEach(() => { instances.length = 0; });

rowsByQuery.links = [
  { src: 'svc-1', dst: 'host-1', st: 'Service', tt: 'Machine', kind: 'primary', style: 'solid' },
  { src: 'svc-1', dst: 'host-2', st: 'Service', tt: 'Machine', kind: 'standby', style: 'dashed' },
  { src: 'svc-2', dst: 'host-2', st: 'Service', tt: 'Machine', kind: 'fallback', style: 'dotted' },
  { src: 'svc-2', dst: 'queue-1', st: 'Service', tt: 'Queue', kind: 'publishes', style: 'whatever' }
];

const graphView = (extra: Record<string, any> = {}) => ({
  component: {
    id: 'g1', type: 'graph', content: 'Links',
    properties: {
      queryName: 'links', sourceField: 'src', targetField: 'dst', sourceGroupField: 'st', targetGroupField: 'tt',
      edgeLabelField: 'kind', layout: 'grid', ...extra
    }
  } as any,
  editMode: false
} as any);

const positions = (cy: any) =>
  Object.fromEntries(cy.nodes().map((n: any) => [n.id(), { ...n.position() }]));

describe('graph: hiding nodes keeps the layout', () => {
  test('a legend click hides all nodes of that type and their edges, a second click shows them', () => {
    const { getByRole } = render(<GraphComponent {...graphView()} />);
    expect(instances).toHaveLength(1);
    const cy = instances[0];
    const before = positions(cy);

    act(() => { fireEvent.click(getByRole('button', { name: /Machine/ })); });
    expect(instances).toHaveLength(1); // no re-creation, so no new layout run
    expect(cy.$id('host-1').visible()).toBe(false);
    expect(cy.$id('host-2').visible()).toBe(false);
    expect(cy.$id('svc-1').visible()).toBe(true);
    expect(cy.$id('queue-1').visible()).toBe(true);
    // edges to hidden nodes are not drawn either
    expect(cy.edges().filter((e: any) => e.target().id().startsWith('host-')).every((e: any) => !e.visible())).toBe(true);
    expect(getByRole('button', { name: /Machine/ }).getAttribute('aria-pressed')).toBe('false');

    act(() => { fireEvent.click(getByRole('button', { name: /Machine/ })); });
    expect(cy.$id('host-1').visible()).toBe(true);
    expect(positions(cy)).toEqual(before);
  });

  test('legendToggle false leaves the legend a plain label', () => {
    const { queryByRole, getByText } = render(<GraphComponent {...graphView({ legendToggle: 'false' })} />);
    expect(getByText('Machine')).toBeTruthy();
    expect(queryByRole('button', { name: /Machine/ })).toBeNull();
  });

  test('hide on click hides one node, its chip shows it again at the same position', () => {
    const { getByRole, getByText, queryByText } = render(<GraphComponent {...graphView()} />);
    const cy = instances[0];
    const before = positions(cy);
    let selected = 0;
    const onSelect = () => { selected += 1; };
    document.addEventListener('row-selected', onSelect);

    act(() => { fireEvent.click(getByRole('button', { name: 'Hide nodes on click' })); });
    act(() => { cy.$id('svc-2').emit('tap'); });
    expect(cy.$id('svc-2').visible()).toBe(false);
    expect(cy.$id('svc-1').visible()).toBe(true);
    expect(selected).toBe(0); // hide mode does not publish a selection
    expect(getByText('Hidden:')).toBeTruthy();

    act(() => { fireEvent.click(getByRole('button', { name: /svc-2/ })); });
    expect(cy.$id('svc-2').visible()).toBe(true);
    expect(queryByText('Hidden:')).toBeNull();
    expect(positions(cy)).toEqual(before);
    expect(instances).toHaveLength(1);

    // hide mode off again: a tap selects as before
    act(() => { fireEvent.click(getByRole('button', { name: 'Hide nodes on click' })); });
    act(() => { cy.$id('svc-2').emit('tap'); });
    expect(cy.$id('svc-2').visible()).toBe(true);
    expect(selected).toBe(1);
    document.removeEventListener('row-selected', onSelect);
  });

  test('"Show all" brings back every hidden node', () => {
    const { getByRole, getByText } = render(<GraphComponent {...graphView()} />);
    const cy = instances[0];
    act(() => { fireEvent.click(getByRole('button', { name: 'Hide nodes on click' })); });
    act(() => { cy.$id('svc-1').emit('tap'); cy.$id('queue-1').emit('tap'); });
    expect(cy.nodes(':visible').map((n: any) => n.id()).sort()).toEqual(['host-1', 'host-2', 'svc-2']);
    act(() => { fireEvent.click(getByText('Show all')); });
    expect(cy.nodes(':visible')).toHaveLength(5);
  });
});

describe('graph: edge line style', () => {
  const styleOf = (cy: any, src: string, dst: string) =>
    cy.edges().filter((e: any) => e.source().id() === src && e.target().id() === dst)[0].style('line-style');

  test('edgeStyleField maps solid / dashed / dotted, anything else is solid', () => {
    render(<GraphComponent {...graphView({ edgeStyleField: 'style' })} />);
    const cy = instances[0];
    expect(styleOf(cy, 'svc-1', 'host-1')).toBe('solid');
    expect(styleOf(cy, 'svc-1', 'host-2')).toBe('dashed');
    expect(styleOf(cy, 'svc-2', 'host-2')).toBe('dotted');
    expect(styleOf(cy, 'svc-2', 'queue-1')).toBe('solid');
  });

  test('without edgeStyleField every edge stays solid', () => {
    render(<GraphComponent {...graphView()} />);
    expect(instances[0].edges().map((e: any) => e.style('line-style'))).toEqual(['solid', 'solid', 'solid', 'solid']);
  });
});

describe('statetimeline: time axis labels', () => {
  const at = (iso: string) => new Date(iso).getTime();
  const fiveTicks = (from: number, span: number) => Array.from({ length: 5 }, (_v, i) => from + (span * i) / 4);

  test('a 5-minute span yields distinct tick labels with seconds', () => {
    const ticks = fiveTicks(at('2026-10-28T17:03:10'), 5 * 60_000);
    const unit = timeAxisUnit(5 * 60_000, ticks);
    expect(unit).toBe('timeSeconds');
    const labels = timeAxisLabels(ticks, unit);
    expect(labels.every((l) => /^\d{2}:\d{2}:\d{2}$/.test(l))).toBe(true);
    expect(new Set(labels).size).toBe(5);
  });

  test('longer ranges keep minutes, days get dates', () => {
    const day = 86_400_000;
    expect(timeAxisUnit(8 * 3_600_000, fiveTicks(at('2026-10-28T08:00:00'), 8 * 3_600_000))).toBe('time');
    expect(timeAxisUnit(2 * day, fiveTicks(at('2026-10-26T08:00:00'), 2 * day))).toBe('datetime');
    expect(timeAxisUnit(10 * day, fiveTicks(at('2026-10-18T08:00:00'), 10 * day))).toBe('date');
  });

  test('two neighbouring ticks never print the same text', () => {
    const t0 = at('2026-10-28T17:03:10');
    expect(timeAxisLabels([t0, t0 + 100, t0 + 1_000], 'timeSeconds')).toEqual(['17:03:10', '', '17:03:11']);
  });

  test('the rendered axis of a short range shows second-precise, distinct labels', () => {
    rowsByQuery.short = [
      { ticket_id: 'A', status: 'x', timestamp: '2026-10-28T17:03:00' },
      { ticket_id: 'A', status: 'y', timestamp: '2026-10-28T17:03:20' },
      { ticket_id: 'B', status: 'x', timestamp: '2026-10-28T17:03:40' }
    ];
    const { container } = render(<StateTimelineComponent {...({
      component: { id: 's1', type: 'statetimeline', content: 'T', properties: { queryName: 'short' } },
      editMode: false
    } as any)} />);
    const axis = Array.from(container.querySelectorAll('svg text'))
      .map((n) => n.textContent || '')
      .filter((l) => /^\d{2}:\d{2}/.test(l));
    expect(axis.length).toBeGreaterThan(1);
    expect(axis.every((l) => /^\d{2}:\d{2}:\d{2}$/.test(l))).toBe(true);
    expect(new Set(axis).size).toBe(axis.length);
  });
});
