/**
 * The platform's contrast rule, tested as a pure computation with invented colours only.
 * The cases where the three former implementations disagreed are listed individually below.
 */
import {
  TEXT_DARK,
  TEXT_LIGHT,
  contrastRatio,
  luminance,
  textOnBackground,
  toRgb
} from '../contrast';
import { surfaceStyle } from '../surface';
import { inkOnFill } from '../../viz/theme';
import { readableTextColor } from '../../modules/contentviewtable/contentViewTablePresentation';

/**
 * The worst achievable value: around relative luminance 0.19 both text colours are equally (mediocre) good.
 * Demanding a higher ratio there means demanding a different background.
 */
const THEORETICAL_MINIMUM = 4.38;

/** Contrast, without every test having to handle the null cases. */
const k = (front: string | undefined, back: string): number => {
  const value = contrastRatio(front, back);
  if (value === null) throw new Error(`not measurable: ${front} on ${back}`);
  return value;
};

describe('luminance per WCAG', () => {
  test('white is 1, black is 0', () => {
    expect(luminance(toRgb('#ffffff')!)).toBeCloseTo(1, 6);
    expect(luminance(toRgb('#000000')!)).toBeCloseTo(0, 6);
  });

  test('mid grey sits at around 0.216 - not at 0.5', () => {
    // This is exactly where the old BT.601 versions went wrong: they held
    // #808080 to be "half bright" and cut at 0.55.
    expect(luminance(toRgb('#808080')!)).toBeCloseTo(0.2159, 3);
  });

  test('contrast is symmetric and ranges from 1 to 21', () => {
    expect(k('#ffffff', '#000000')).toBeCloseTo(21, 1);
    expect(k('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(k('#4d7fbb', '#4d7fbb')).toBeCloseTo(1, 6);
  });

  test('unreadable colours yield no value instead of a guessed one', () => {
    expect(contrastRatio('linear-gradient(#fff,#000)', '#ffffff')).toBeNull();
    expect(contrastRatio('#ffffff', 'transparent')).toBeNull();
  });
});

describe('text on a surface', () => {
  test.each([
    ['#ffffff'], ['#000000'], ['#7f7f7f'], ['#0a1e3c'], ['#c4e8b2'],
    ['#3d2b56'], ['#ffe066'], ['#8f8f8f'], ['#1a1a1a'], ['#e0e0e0'],
    ['rgb(120, 30, 200)'], ['#abc'], ['#004f4f'], ['#b76e79'], ['#2f6f4f']
  ])('%s gets the better of the two text colours', (background) => {
    const chosen = textOnBackground(background)!;
    const other = chosen === TEXT_DARK ? TEXT_LIGHT : TEXT_DARK;
    expect(k(chosen, background)).toBeGreaterThanOrEqual(k(other, background));
  });

  test('the theoretical minimum holds across the whole grey ramp', () => {
    // 256 invented shades of grey: not a single one may fall below what is
    // possible at all at that brightness.
    for (let i = 0; i < 256; i++) {
      const background = '#' + i.toString(16).padStart(2, '0').repeat(3);
      expect(k(textOnBackground(background), background)).toBeGreaterThanOrEqual(THEORETICAL_MINIMUM);
    }
  });

  test('a colour cube of invented colours holds the same minimum', () => {
    for (let r = 0; r <= 255; r += 51) {
      for (let g = 0; g <= 255; g += 51) {
        for (let b = 0; b <= 255; b += 51) {
          const background = '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
          expect(k(textOnBackground(background), background)).toBeGreaterThanOrEqual(THEORETICAL_MINIMUM);
        }
      }
    }
  });

  test('backgrounds that cannot be judged get NO text colour', () => {
    // Otherwise a guessed colour would override the inherited one - in doubt,
    // no value at all is better than a wrong one.
    expect(textOnBackground('transparent')).toBeUndefined();
    expect(textOnBackground('linear-gradient(#fff, #000)')).toBeUndefined();
    expect(textOnBackground('rebeccapurple')).toBeUndefined();
    expect(textOnBackground(undefined)).toBeUndefined();
    expect(textOnBackground('')).toBeUndefined();
  });
});

describe('backgrounds on which a fixed luminance threshold picks poorly readable text', () => {
  /*
   * Each row: background colour, what a luminance threshold of 0.45 picks and the contrast of that pick. The last
   * column is the minimum contrast textOnBackground reaches.
   */
  test.each([
    // background  threshold pick   its ratio  minimum
    ['#86b6ef', '#ffffff', 2.11, 9.3],
    ['#eda100', '#ffffff', 2.17, 9.0],
    ['#9ca3af', '#ffffff', 2.54, 7.7],
    ['#999999', '#ffffff', 2.85, 6.9],
    ['#e88f8f', '#ffffff', 2.40, 8.2]
  ])('%s: a threshold pick of %s gives only %s:1', (background, oldColor, oldValue, newMinimum) => {
    // The threshold pick really is that poor
    expect(k(oldColor as string, background as string)).toBeCloseTo(oldValue as number, 1);
    // and textOnBackground picks a different, better colour
    const now = textOnBackground(background as string)!;
    expect(now).not.toBe(oldColor);
    expect(k(now, background as string)).toBeGreaterThanOrEqual(newMinimum as number);
  });

  test.each([
    // A BT.601 threshold of 0.55 gives these backgrounds light text although
    // dark text is considerably better.
    ['#1baf7a', '#f9fafb', 2.69, 6.9],
    ['#eb6834', '#f9fafb', 3.06, 6.1],
    ['#8c8c8c', '#f9fafb', 3.22, 5.8]
  ])('%s: a BT.601 pick of %s gives only %s:1', (background, oldColor, oldValue, newMinimum) => {
    expect(k(oldColor as string, background as string)).toBeCloseTo(oldValue as number, 1);
    expect(k(textOnBackground(background as string), background as string))
      .toBeGreaterThanOrEqual(newMinimum as number);
  });
});

describe('table, surface and chart give the same answer', () => {
  /*
   * The same background colour produces the same text colour in the table, on the tile and in the chart.
   */
  const backgrounds = [
    '#86b6ef', '#1baf7a', '#eda100', '#999999', '#0a1e3c', '#ffe066',
    '#3d2b56', '#c4e8b2', '#7f7f7f', '#ffffff', '#000000', '#b76e79'
  ];

  test.each(backgrounds)('%s yields the same text colour everywhere', (background) => {
    const fromTable = readableTextColor(background);
    const fromChart = inkOnFill(background);
    // In light mode surfaceStyle leaves the surface colour unchanged.
    const fromSurface = surfaceStyle(background, false).color;

    expect(fromTable).toBe(fromChart);
    expect(fromSurface).toBe(fromChart);
  });

  test('this also holds for the recoloured surfaces of dark mode', () => {
    // A light neutral tone becomes a dark surface in dark mode - the text has
    // to follow the converted surface, not the one that was entered.
    const style = surfaceStyle('#ffffff', true);
    expect(style.backgroundColor).not.toBe('#ffffff');
    expect(style.color).toBe(inkOnFill(style.backgroundColor));
    expect(k(style.color, style.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  test('all three treat unreadable backgrounds equally cautiously', () => {
    expect(readableTextColor('transparent')).toBeUndefined();
    // The chart MUST return a colour - it colours a label that would otherwise
    // get none at all. It therefore falls back to the dark one.
    expect(inkOnFill('transparent')).toBe(TEXT_DARK);
    expect(surfaceStyle('transparent', false).color).toBe(TEXT_DARK);
  });
});
