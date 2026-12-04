import { stackStickyOffsets, stickyInset, StickyEntry } from '../sticky/stickyOffsets';

const entry = (id: string, height: number, extra: Partial<StickyEntry> = {}): StickyEntry => ({ id, edge: 'top', scope: 'page', height, offset: 0, ...extra });

test('page-level sticky containers stack: each starts where the previous one ends, offsets included', () => {
  const offsets = stackStickyOffsets([entry('header', 64), entry('actions', 40, { offset: 8 }), entry('filters', 30)]);
  expect(offsets).toEqual({ header: 0, actions: 72, filters: 112 });
});

test("a tab bar inside a container stacks below the page regions but not below another container's tab bar", () => {
  const offsets = stackStickyOffsets([entry('header', 64), entry('tabs:case', 44, { scope: 'case' }), entry('tabs:history', 44, { scope: 'history' })]);
  // The first container's tab bar has scrolled away with its container when the second one sticks.
  expect(offsets['tabs:case']).toBe(64);
  expect(offsets['tabs:history']).toBe(64);
});

test('bottom regions stack upwards from the end of the document and do not move top regions', () => {
  const offsets = stackStickyOffsets([entry('header', 50), entry('save', 48, { edge: 'bottom' }), entry('status', 24, { edge: 'bottom', offset: 4 })]);
  expect(offsets).toEqual({ header: 0, save: 28, status: 4 });
});

test('the inset for a container covers the page regions and its own tab bar, nothing of other containers', () => {
  const entries = [
    entry('header', 64),
    entry('tabs:case', 44, { scope: 'case' }),
    entry('tabs:other', 30, { scope: 'other' }),
    entry('save', 48, { edge: 'bottom' })
  ];
  expect(stickyInset(entries, 'case')).toBe(108);
  expect(stickyInset(entries, 'other')).toBe(94);
  expect(stickyInset(entries, 'none')).toBe(64);
});

test('unmeasured or negative values never pull a region upwards', () => {
  const offsets = stackStickyOffsets([entry('a', NaN), entry('b', -20, { offset: -5 }), entry('c', 10)]);
  expect(offsets).toEqual({ a: 0, b: 0, c: 0 });
});
