/**
 * The histogram drew at most four groups and bundled the rest into "Other". maxGroups now raises that (up to the eight
 * categorical colours); without it the four stay.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { HistogramComponent } from '../HistogramComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace('{{n}}', o?.n ?? '').replace('{{other}}', o?.other ?? '').replace('{{max}}', o?.max ?? '')
  })
}));
afterEach(cleanup);

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F'].flatMap((g, i) => Array.from({ length: 6 - i }, (_, k) => ({ g, v: k * 10 + i })));
const draw = (properties: Record<string, string>) =>
  render(
    <PageQueryOverrideContext.Provider value={{ q: { data: ROWS, isLoading: false, error: null, lastRun: 'now' } as any }}>
      <HistogramComponent editMode={false} component={{ id: 'h', type: 'histogram', content: 'Spread', properties: { queryName: 'q', valueField: 'v', groupField: 'g', ...properties } } as any} />
    </PageQueryOverrideContext.Provider>
  );

test('by default four groups are drawn and two are bundled', () => {
  draw({});
  expect(screen.getByText('2 more groups are bundled into "Other" (at most 4 groups).')).toBeTruthy();
});

test('maxGroups 6 draws every group without an Other bundle', () => {
  const { container } = draw({ maxGroups: '6' });
  expect(container.textContent).not.toContain('bundled');
  expect(screen.queryByText('Other')).toBeNull();
  ['A', 'F'].forEach(g => expect(screen.getAllByText(g).length).toBeGreaterThan(0));
});
