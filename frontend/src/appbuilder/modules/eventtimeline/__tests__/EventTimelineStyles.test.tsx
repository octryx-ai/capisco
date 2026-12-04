/**
 * The styled drawings in jsdom: lanes per status with the counts, the status
 * as a shape in the legend, a selection that dims the rest and is cleared by
 * a click on the empty plot; the track bundles a dense burst into a count
 * chip that zooms in, with a minimap; cards carry subtitle and country; and
 * a page without timelineStyle keeps the classic pins.
 */
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';

const i18nStub = vi.hoisted(() => ({
  t: (k: string, o?: any) => (o && o.defaultValue ? String(o.defaultValue).replace('{{count}}', o.count) : k),
  i18n: { language: 'en' }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => i18nStub }));
const rowsByQuery = vi.hoisted(() => ({}) as Record<string, any[]>);
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name?: string) => ({
    exists: !!name && name in rowsByQuery,
    data: (name && rowsByQuery[name]) || [],
    loading: false,
    error: null,
    truncated: false
  }),
  usePageQueryNames: () => Object.keys(rowsByQuery)
}));
vi.mock('../../../utils/pageParams', () => ({ setPageParam: vi.fn() }));

import { EventTimelineComponent } from '../EventTimelineComponent';
import { EventTimelineModule } from '../index';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 });
});

const H = 3_600_000,
  base = Date.UTC(2026, 6, 27, 6);
rowsByQuery.events = [
  { id: 'a', t: new Date(base).toISOString(), amount: 29.96, status: 'Completed', shop: 'hub-north', cc: 'FR', channel: 'location' },
  { id: 'b', t: new Date(base + 30 * H).toISOString(), amount: 12.4, status: 'Pending', shop: 'store-online', cc: 'IE', channel: 'computer' },
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `f${i}`,
    t: new Date(base + 100 * H + i * 60_000).toISOString(),
    amount: 100 + i,
    status: 'Blocked',
    shop: 'hub-port',
    cc: 'NL',
    channel: 'computer'
  }))
];
const component = (extra: any = {}) =>
  ({
    id: 'tl',
    type: 'eventtimeline',
    content: 'Timeline',
    properties: {
      queryName: 'events',
      timeField: 't',
      labelField: 'amount',
      labelFormat: 'currency',
      currency: 'USD',
      colorField: 'status',
      idField: 'id',
      iconField: 'channel',
      subtitleField: 'shop',
      countryField: 'cc',
      ...extra
    }
  }) as any;

test('a new tile starts with the recommended style; a page without the key keeps the classic pins', () => {
  expect(EventTimelineModule.createNew().properties.timelineStyle).toBe('lanes');
  const r = render(<EventTimelineComponent component={component()} editMode={false} />);
  expect(r.container.querySelector('[data-timeline-style="classic"]')).not.toBeNull();
  expect(r.getByText('US$29.96')).toBeTruthy();
});

test('lanes: one lane per status with its count, calm lanes first; the biggest value of a lane gets its pill', () => {
  const r = render(<EventTimelineComponent component={component({ timelineStyle: 'lanes' })} editMode={false} />);
  const svg = r.container.querySelector('[data-timeline-style="lanes"] svg[role="img"]')!;
  const texts = [...svg.querySelectorAll('text')].map(n => n.textContent);
  const lanes = ['Completed', 'Pending', 'Blocked'].map(name => texts.indexOf(name));
  expect(lanes.every(i => i >= 0)).toBe(true);
  expect(lanes).toEqual([...lanes].sort((x, y) => x - y));
  expect(texts).toContain('10');
  expect(texts).toContain('US$12.40');
  // the blocked burst is one marker at this zoom, with a count badge
  expect(r.container.querySelector('[data-pin^="cluster:"]')).not.toBeNull();
});

test('lanes: selecting an event dims the others; a click on the empty plot ends the focus', () => {
  const selected = vi.fn();
  document.addEventListener('row-selected', selected);
  const r = render(<EventTimelineComponent component={component({ timelineStyle: 'lanes' })} editMode={false} />);
  const pin = r.container.querySelector('[data-pin="b#1"]')!;
  act(() => {
    fireEvent.click(pin);
  });
  expect((selected.mock.calls[0][0] as CustomEvent).detail.data.id).toBe('b');
  expect(r.container.querySelector('[data-pin="a#0"]')!.getAttribute('opacity')).toBe('0.28');
  expect(r.container.querySelector('[data-pin="b#1"]')!.getAttribute('opacity')).toBe('1');
  const plot = r.container.querySelector('[data-timeline-style="lanes"] svg[role="img"]')!.parentElement!;
  act(() => {
    fireEvent.pointerDown(plot, { clientX: 300, clientY: 40, pointerId: 1 });
    fireEvent.pointerUp(plot, { clientX: 300, clientY: 40, pointerId: 1 });
  });
  expect(r.container.querySelector('[data-pin="a#0"]')!.getAttribute('opacity')).toBe('1');
  document.removeEventListener('row-selected', selected);
});

test('track: the burst is a count chip with the critical shape, a click zooms in; minimap below', () => {
  const r = render(<EventTimelineComponent component={component({ timelineStyle: 'track' })} editMode={false} />);
  const chip = r.container.querySelector('[data-pin^="cluster:"]')!;
  expect(chip.textContent).toBe('10');
  expect(r.container.querySelector('[data-no-pan]')).not.toBeNull();
  const before = r.container.querySelector('[data-range-caption]')!.textContent;
  act(() => {
    fireEvent.click(chip);
  });
  expect(r.container.querySelector('[data-range-caption]')!.textContent).not.toBe(before);
  // zoomed in: the ten events now stand on their own
  expect(r.container.querySelectorAll('[data-pin^="f"]').length).toBeGreaterThan(1);
});

test('cards: time, amount, subtitle and country per event; legend entries are toggles with a status shape', () => {
  const r = render(<EventTimelineComponent component={component({ timelineStyle: 'card' })} editMode={false} />);
  const card = r.container.querySelector('div[data-pin="b#1"]')!;
  expect(card.textContent).toContain('US$12.40');
  expect(card.textContent).toContain('store-online');
  expect(card.querySelector('.apb-country')).not.toBeNull();
  const blocked = r.getByRole('button', { name: /Blocked/ });
  expect(blocked.querySelector('svg')).not.toBeNull();
  act(() => {
    fireEvent.click(blocked);
  });
  expect(blocked.getAttribute('aria-pressed')).toBe('false');
  expect(r.container.querySelector('[data-pin^="cluster:"]')).toBeNull();
});
