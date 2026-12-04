import { collapseThreshold, nextCompact } from '../sticky/compactOnScroll';

test('a collapsing header turns compact past the threshold and opens again only near the top (no flicker)', () => {
  const base = { threshold: 120, range: 3000, delta: 140 };
  expect(nextCompact(false, { ...base, top: 100 })).toBe(false);
  expect(nextCompact(false, { ...base, top: 121 })).toBe(true);
  // between a quarter of the threshold and the threshold it keeps its state
  expect(nextCompact(true, { ...base, top: 60 })).toBe(true);
  expect(nextCompact(false, { ...base, top: 60 })).toBe(false);
  expect(nextCompact(true, { ...base, top: 30 })).toBe(false);
});

test('a page that would have nothing left to scroll once the header is compact keeps the header open (no collapse/expand loop)', () => {
  // scroll range 220px, the header gives back 140px: compact would leave 80px < threshold
  expect(nextCompact(false, { top: 200, threshold: 120, range: 220, delta: 140 })).toBe(false);
  expect(nextCompact(false, { top: 200, threshold: 120, range: 400, delta: 140 })).toBe(true);
});

test('the threshold is clamped and defaults to 120 px', () => {
  expect(collapseThreshold(undefined)).toBe(120);
  expect(collapseThreshold('')).toBe(120);
  expect(collapseThreshold(2)).toBe(8);
  expect(collapseThreshold('300')).toBe(300);
});
