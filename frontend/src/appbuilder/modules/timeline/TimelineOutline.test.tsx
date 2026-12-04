/**
 * The outline look of the vertical timeline: opt-in (classic stays the
 * default for existing pages), day headers on the local day of the display
 * zone, the status as shape and pill.
 */
import React from 'react';
import { render } from '@testing-library/react';
import { outlineTime, withDayHeaders, clockText } from './outlineModel';

vi.mock('../../hooks/usePageData', () => ({
  usePageQuery: () => ({
    exists: true,
    loading: false,
    error: null,
    truncated: false,
    data: [
      { at: '2026-07-30T23:30:00Z', title: 'Order placed', status: 'Rejected', icon: 'person' },
      { at: '2026-07-30T21:30:00Z', title: 'Alert raised', status: 'Delayed', icon: 'alert' }
    ]
  })
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (k: string, o?: any) => o?.defaultValue || k }) }));
vi.mock('i18next', () => ({ default: { t: (k: string, o?: any) => o?.defaultValue || k } }));
import { TimelineComponent } from './TimelineComponent';
import { TimelineModule } from './index';

test('day headers follow the display zone: 23:30 UTC is already the next day in Paris', () => {
  const rows = [{ at: '2026-07-30T23:30:00Z' }, { at: '2026-07-30T21:30:00Z' }, { at: 'not a time' }];
  const items = withDayHeaders(rows, r => outlineTime(r.at, 'Europe/Paris'), 'en-GB', Date.UTC(2026, 10, 1));
  expect(items.filter(i => i.kind === 'day').map(i => (i as any).label)).toEqual(['Fri 31 July', 'Thu 30 July']);
  expect(items.filter(i => i.kind === 'row')).toHaveLength(3);
  expect(clockText(outlineTime('2026-07-30T23:30:00Z', 'Europe/Paris')!, 'en-GB')).toBe('01:30');
  // a JDBC local timestamp is the wall clock already
  expect(clockText(outlineTime('2026-07-31 18:24:00', 'Europe/Paris')!, 'en-GB')).toBe('18:24');
  expect(outlineTime('', 'Europe/Paris')).toBeNull();
});

test('outline only when asked for: status as pill and shape, day headers; new tiles start with it', () => {
  expect(TimelineModule.createNew().properties.timelineStyle).toBe('outline');
  const props = { queryName: 'events', timeField: 'at', titleField: 'title', iconField: 'icon', statusField: 'status', timeZone: 'Europe/Paris' };
  const outline = render(
    <TimelineComponent component={{ id: 'o', type: 'timeline', properties: { ...props, timelineStyle: 'outline' } } as any} editMode={false} />
  );
  expect(outline.container.querySelector('.apb-timeline-outline')).not.toBeNull();
  expect(outline.getByText('Rejected')).toBeTruthy();
  expect(outline.getByText('Fri 31 July')).toBeTruthy();
  outline.unmount();
  const classic = render(<TimelineComponent component={{ id: 'c', type: 'timeline', properties: props } as any} editMode={false} />);
  expect(classic.container.querySelector('.apb-timeline-outline')).toBeNull();
  expect(classic.queryByText('Rejected')).toBeNull();
});
