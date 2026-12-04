import { resolveActiveSection, sectionFromHash, sectionScrollTop, sectionsToMount } from '../sectionScroll';

const boxes = [
  { id: 'overview', top: 120, bottom: 720 },
  { id: 'history', top: 740, bottom: 1500 },
  { id: 'notes', top: 1520, bottom: 1700 }
];
const shift = (by: number) => boxes.map(box => ({ ...box, top: box.top - by, bottom: box.bottom - by }));

test('the current section is the last one whose top has reached the line below the sticky bar', () => {
  const line = 100; // scroller top + stuck regions
  expect(resolveActiveSection(boxes, line, false)).toBe('overview'); // before the first section reaches the line
  expect(resolveActiveSection(shift(639), line, false)).toBe('history'); // 740-639 = 101: within the 2px tolerance
  expect(resolveActiveSection(shift(600), line, false)).toBe('overview');
  expect(resolveActiveSection(shift(1000), line, false)).toBe('history');
});

test('at the end of the scroll range a short last section that cannot reach the line still becomes current', () => {
  const end = shift(900); // notes starts at 620, below the line, but the page cannot scroll further
  expect(resolveActiveSection(end, 100, false)).toBe('history');
  expect(resolveActiveSection(end, 100, true, 900)).toBe('notes');
  expect(resolveActiveSection([], 100, true)).toBe('');
});

test('the scroll target puts the section top just under the stuck regions, clamped to the scroll range', () => {
  // section 900px below the scroller top, scrolled 300px, 108px of sticky header + tab bar
  expect(sectionScrollTop(900, 0, 300, 108)).toBe(1092);
  expect(sectionScrollTop(50, 40, 0, 108)).toBe(0);
  expect(sectionScrollTop(5000, 0, 0, 0, 2400)).toBe(2400);
});

test('deep links name a known section only; encoded ids are decoded', () => {
  expect(sectionFromHash('#history', ['overview', 'history'])).toBe('history');
  expect(sectionFromHash('#unknown', ['overview'])).toBeNull();
  expect(sectionFromHash('', ['overview'])).toBeNull();
  expect(sectionFromHash('#case%2Dnotes', ['case-notes'])).toBe('case-notes');
});

test('a jump mounts the target and every section above it, keeping what was already mounted', () => {
  const next = sectionsToMount(['a', 'b', 'c', 'd'], 'c', new Set(['a', 'd']));
  expect([...next].sort()).toEqual(['a', 'b', 'c', 'd']);
  expect([...sectionsToMount(['a', 'b'], 'zz', new Set(['a']))]).toEqual(['a']);
});

test('an area fills what is left of the window below its top edge, keeps the content after it in view and never gets lower than its minimum', async () => {
  const { areaHeight } = await import('../sectionScroll');
  // 1000px window, the case header and the tab bar take 430px, a 56px action bar and 16px padding follow the area
  expect(areaHeight({ viewportHeight: 1000, offsetTop: 430, below: 72 })).toBe(498);
  // what follows the area counts only up to 240px (a long block below must not squeeze the area)
  expect(areaHeight({ viewportHeight: 1000, offsetTop: 300, below: 2000 })).toBe(460);
  // a small window: the minimum wins and the page scrolls a little instead
  expect(areaHeight({ viewportHeight: 600, offsetTop: 430, below: 72 })).toBe(320);
  expect(areaHeight({ viewportHeight: 600, offsetTop: 430, below: 72, min: 200 })).toBe(200);
  // absurd minimums are clamped
  expect(areaHeight({ viewportHeight: 600, offsetTop: 0, below: 0, min: 10 })).toBe(600);
});
