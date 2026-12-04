import { splitOverflow } from '../buttonOverflow';

// "Edit": six buttons of these widths on a row; More button 70px, gap 8px
const widths = [170, 100, 130, 150, 120, 140];
const base = { widths, gap: 8, moreWidth: 70, selected: -1 };

test('everything that fits stays on the line, no menu', () => {
  const sum = widths.reduce((a, b) => a + b, 0) + 5 * 8;
  expect(splitOverflow({ ...base, available: sum })).toEqual({ visible: [0, 1, 2, 3, 4, 5], hidden: [] });
});

test('too narrow: the buttons that fit next to the More button stay, in order; the rest go into the menu', () => {
  // room = 600 - 70 - 8 = 522: 170 + 8 + 100 + 8 + 130 = 416, + 8 + 150 = 574 > 522
  expect(splitOverflow({ ...base, available: 600 })).toEqual({ visible: [0, 1, 2], hidden: [3, 4, 5] });
});

test('the selected option never lands in the menu: the last visible ones give way, the order is kept', () => {
  expect(splitOverflow({ ...base, available: 600, selected: 5 })).toEqual({ visible: [0, 1, 5], hidden: [2, 3, 4] });
  // a visible selection changes nothing
  expect(splitOverflow({ ...base, available: 600, selected: 1 })).toEqual({ visible: [0, 1, 2], hidden: [3, 4, 5] });
});

test('maxVisible caps the line even when there is room; the selection still stays', () => {
  expect(splitOverflow({ ...base, available: 5000, maxVisible: 2 })).toEqual({ visible: [0, 1], hidden: [2, 3, 4, 5] });
  expect(splitOverflow({ ...base, available: 5000, maxVisible: 2, selected: 4 })).toEqual({ visible: [0, 4], hidden: [1, 2, 3, 5] });
  expect(splitOverflow({ ...base, available: 5000, maxVisible: 6 }).hidden).toEqual([]);
});

test('a row narrower than any button keeps only the More button (and the selection)', () => {
  expect(splitOverflow({ ...base, available: 80 })).toEqual({ visible: [], hidden: [0, 1, 2, 3, 4, 5] });
  expect(splitOverflow({ ...base, available: 80, selected: 2 })).toEqual({ visible: [2], hidden: [0, 1, 3, 4, 5] });
});
