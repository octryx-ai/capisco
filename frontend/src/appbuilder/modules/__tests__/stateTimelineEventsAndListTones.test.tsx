/**
 * Two reusable building blocks for overview / history pages:
 *  - statetimeline display 'events': a dot per row on its track, pinned state colours, flags, a dot opens a page;
 *  - list with toneField + link: a severity stripe per row and a click that opens a filtered page.
 * The segment display and a plain list are covered by their own tests.
 */
import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { getVizTheme } from '../../viz/theme';
const LIGHT = getVizTheme('light');

const i18nStub = vi.hoisted(() => ({ t: (k: string, o?: any) => (o && o.defaultValue) || k, i18n: { language: 'en' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => i18nStub }));

const rowsByQuery = vi.hoisted(() => ({} as Record<string, any[]>));
vi.mock('../../hooks/usePageData', () => ({
  usePageQuery: (name?: string) => ({ exists: !!name && name in rowsByQuery, data: (name && rowsByQuery[name]) || [], loading: false, error: null }),
  usePageQueryNames: () => Object.keys(rowsByQuery)
}));

const navigate = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useOptionalNavigate', () => ({ useOptionalNavigate: () => navigate }));

import { StateTimelineComponent } from '../statetimeline/StateTimelineComponent';
import { ListComponent } from '../list/ListComponent';

beforeAll(() => {
  (global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  // jsdom lays nothing out; the timeline only draws with a measured box
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 200 });
  if (!window.matchMedia) {
    (window as any).matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  }
});

beforeEach(() => navigate.mockReset());

const view = (type: string, properties: Record<string, any>) =>
  ({ component: { id: `t-${type}`, type, content: 'Test', properties } as any, editMode: false } as any);

describe('statetimeline display events', () => {
  rowsByQuery.history = [
    { lane: 'web-1', at: '2026-10-01T08:00:00Z', state: 'ok', change: '', ref: 'T1' },
    { lane: 'web-1', at: '2026-10-05T08:00:00Z', state: 'ok', change: 'v1.4 → v1.5', ref: 'T2' },
    { lane: 'web-2', at: '2026-10-06T08:00:00Z', state: 'down', change: 'web-1 → web-2', ref: 'T3' }
  ];
  const props = {
    queryName: 'history', display: 'events', entityField: 'lane', timeField: 'at', stateField: 'state',
    markerField: 'change', stateColors: '{"down":"critical","ok":"good"}', link: '{"pageId":7,"params":{"ref":"ref"}}'
  };

  test('one dot per row, coloured by the pinned state colour, flags for changes', () => {
    const { container, getByText, unmount } = render(<StateTimelineComponent {...view('statetimeline', props)} />);
    const dots = Array.from(container.querySelectorAll('circle'));
    expect(dots).toHaveLength(3);
    expect(dots.filter((c) => c.getAttribute('fill') === LIGHT.status.critical)).toHaveLength(1);
    expect(dots.filter((c) => c.getAttribute('fill') === LIGHT.status.good)).toHaveLength(2);
    expect(getByText('web-1 → web-2')).toBeTruthy();
    expect(getByText('v1.4 → v1.5')).toBeTruthy();
    // the last flag sits at the right edge: it points left so its text stays inside the chart
    expect(getByText('web-1 → web-2').getAttribute('text-anchor')).toBe('end');
    unmount();
  });

  test('a dot opens the linked page with the values of its row', () => {
    const { container, unmount } = render(<StateTimelineComponent {...view('statetimeline', props)} />);
    const down = Array.from(container.querySelectorAll('circle')).find((c) => c.getAttribute('fill') === LIGHT.status.critical)!;
    fireEvent.click(down);
    expect(navigate).toHaveBeenCalledWith('/appbuilder/7/view?ref=T3');
    unmount();
  });
});

describe('statetimeline events seconds apart', () => {
  rowsByQuery.burst = [
    { lane: 'server-a', at: '2026-10-28T21:48:20Z', state: 'other' },
    { lane: 'server-a', at: '2026-10-28T21:48:23Z', state: 'other' },
    { lane: 'server-a', at: '2026-10-28T21:48:26Z', state: 'restart' }
  ];

  test('axis labels are spread over the shown range and never overlap', () => {
    const { container, unmount } = render(<StateTimelineComponent {...view('statetimeline', {
      queryName: 'burst', display: 'events', entityField: 'lane', timeField: 'at', stateField: 'state'
    })} />);
    const xs = Array.from(container.querySelectorAll('text'))
      .filter((el) => /\d:\d\d/.test(el.textContent || ''))
      .map((el) => Number(el.getAttribute('x')));
    expect(xs.length).toBeGreaterThanOrEqual(2);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeGreaterThan(60));
    unmount();
  });
});

describe('list with a severity stripe', () => {
  rowsByQuery.issues = [
    { title: 'Queue backlog above 340 jobs for 1 h', tone: 'critical', subject: 'queue-1' },
    { title: 'Disk usage above 80 %', tone: 'warning', subject: 'disk-7' }
  ];

  test('severity stripe per row and a click opens the filtered page', () => {
    const { getByText, unmount } = render(<ListComponent {...view('list', {
      queryName: 'issues', titleTemplate: '${title}', toneField: 'tone', link: '{"pageId":9,"params":{"subject":"subject"}}'
    })} />);
    const row = (text: string) => getByText(text).closest('div[style*="border-left"]') as HTMLElement;
    expect(row('Queue backlog above 340 jobs for 1 h').style.borderLeft).toContain('5px solid');
    expect(row('Disk usage above 80 %').style.borderLeft).not.toBe(row('Queue backlog above 340 jobs for 1 h').style.borderLeft);
    fireEvent.click(getByText('Disk usage above 80 %'));
    expect(navigate).toHaveBeenCalledWith('/appbuilder/9/view?subject=disk-7');
    unmount();
  });
});

describe('list as chips', () => {
  rowsByQuery.signals = [
    { title: 'Order delayed at another warehouse', extra: '2026-10-26', tone: 'critical', ticket_id: '' },
    { title: 'Related ticket 4093', extra: '', tone: 'neutral', ticket_id: 't-4093' }
  ];

  test('tinted chips; only a row that fills the required link parameter opens the page', () => {
    const { container, getByText, unmount } = render(<ListComponent {...view('list', {
      queryName: 'signals', layout: 'chips', titleTemplate: '${title}', subtitleTemplate: '${extra}', toneField: 'tone',
      link: '{"pageId":7,"params":{"ticket_id":"ticket_id"},"requiredParams":["ticket_id"]}'
    })} />);
    const chips = container.querySelectorAll('span[data-tone]');
    expect(chips).toHaveLength(2);
    expect((chips[0] as HTMLElement).dataset.tone).toBe('critical');
    expect(chips[0].getAttribute('role')).toBeNull();
    fireEvent.click(getByText('Order delayed at another warehouse'));
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(getByText('Related ticket 4093'));
    expect(navigate).toHaveBeenCalledWith('/appbuilder/7/view?ticket_id=t-4093');
    unmount();
  });
});
