import { describe, it, expect } from 'vitest';
import { RuleTester } from 'eslint';
import backgroundNeedsTextColor from '../../../eslint-rules/background-needs-text-color.mjs';
import { TEXT_ON_TONE } from '../utils/surface';

/*
 * Guards the rule "whoever sets the background sets the text colour": it reports what it should and stays silent on
 * colour pickers and chart palettes (listed as valid). The colour pairs are measured per WCAG 2.1 against 4.5:1.
 */

// --- Contrast per WCAG 2.1 ---
const toRgb = (color: string): [number, number, number, number] => {
  const c = color.trim().toLowerCase();
  if (c === 'white') return [255, 255, 255, 1];
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(c);
  if (short) return [...[1, 2, 3].map(i => parseInt(short[i] + short[i], 16)), 1] as any;
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(c);
  if (long) return [...[1, 2, 3].map(i => parseInt(long[i], 16)), 1] as any;
  const rgba = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*(?:[,/]\s*([\d.]+))?\)$/.exec(c);
  if (rgba) return [+rgba[1], +rgba[2], +rgba[3], rgba[4] === undefined ? 1 : +rgba[4]];
  throw new Error(`unknown colour: ${color}`);
};

const luminance = (rgb: number[]): number => {
  const [r, g, b] = rgb.map(v => {
    const k = v / 255;
    return k <= 0.03928 ? k / 12.92 : Math.pow((k + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Ratio of text to background; semi-transparent text is composited first. */
export const contrastRatio = (text: string, background: string): number => {
  const bg = toRgb(background);
  const fg = toRgb(text);
  const composited = fg[3] === 1 ? fg.slice(0, 3) : [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  const a = luminance(composited);
  const b = luminance(bg.slice(0, 3));
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
};

// The values from src/index.css - light and dark.
const LIGHT = { text: '#374151', base: '#ffffff', sunken: '#f9fafb', raised: '#f3f4f6' };
const DARK = { text: 'rgba(255, 255, 255, 0.86)', base: '#2b2b2b', sunken: '#1f1f1f', raised: '#363636' };

describe('contrast of the colour pairs', () => {
  it('text on surface holds 4.5:1 - in light mode', () => {
    expect(contrastRatio(LIGHT.text, LIGHT.base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT.text, LIGHT.sunken)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT.text, LIGHT.raised)).toBeGreaterThanOrEqual(4.5);
  });

  it('text on surface holds 4.5:1 - in dark mode', () => {
    expect(contrastRatio(DARK.text, DARK.base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK.text, DARK.sunken)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK.text, DARK.raised)).toBeGreaterThanOrEqual(4.5);
  });

  it('TEXT_ON_TONE holds on every meaning-carrying tone', () => {
    // selection blue, info indigo, error red, caution yellow, access green
    for (const tone of ['#f0f9ff', '#eff6ff', '#e0f2fe', '#eef2ff', '#fef2f2', '#fff5f5', '#fee2e2', '#fef3c7', '#dcfce7']) {
      expect(contrastRatio(TEXT_ON_TONE, tone)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('documents the fixed case: inherited text on a fixed #f9fafb was unreadable', () => {
    // This is how it stood in the event editor: light background, text from --apb-text.
    expect(contrastRatio(DARK.text, '#f9fafb')).toBeLessThan(1.1);
    // And this is how it stands now - both values come from the same theme.
    expect(contrastRatio(DARK.text, DARK.sunken)).toBeGreaterThanOrEqual(4.5);
  });
});

/*
 * RuleTester creates its own describe/it cases and therefore has to sit at the
 * top level - nested inside an it() it bails out.
 */
const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } }
  }
});

tester.run('house/background-needs-text-color', backgroundNeedsTextColor as any, {
      valid: [
        // Surface via the theme - follows along in dark mode
        `const a = <div style={{ backgroundColor: 'var(--apb-surface, #fff)' }} />;`,
        // Surface fixed, but the text colour set explicitly with it
        `const a = <div style={{ backgroundColor: '#f0f9ff', color: '#1f2937' }} />;`,
        // No surface, no obligation
        `const a = <div style={{ backgroundColor: 'transparent' }} />;`,
        `const a = <div style={{ color: '#374151' }} />;`,
        // Default value of a colour picker: not a style object, never affected
        `const a = <input type="color" value={props.color || '#2563eb'} />;`,
        // Chart palette: not a style object
        `const PALETTE = ['#2563eb', '#16a34a', '#f59e0b'];`,
        // Colour out of the data: cannot be judged, so no alarm
        `const a = <div style={{ backgroundColor: row.color }} />;`,
        // A spread can bring the text colour along
        `const a = <div style={{ ...base, backgroundColor: '#fff' }} />;`
      ],
      invalid: [
        {
          code: `const a = <div style={{ backgroundColor: '#f9fafb' }}>Text</div>;`,
          errors: [{ messageId: 'missingTextColor' }]
        },
        {
          code: `const a = <div style={{ background: 'white', padding: 8 }}>Text</div>;`,
          errors: [{ messageId: 'missingTextColor' }]
        },
        {
          code: `const a = <div style={{ backgroundColor: light ? '#fff' : '#f3f4f6' }}>Text</div>;`,
          errors: [{ messageId: 'missingTextColor' }]
        }
      ]
});
