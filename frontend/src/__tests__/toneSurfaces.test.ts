/**
 * The tone surfaces (-50/-100 backgrounds and text, light and dark) must keep readable contrast; the dark table lives
 * in index.css and the light side comes from Tailwind's colour table. The values are read from the files instead of
 * written down twice, so a failure means a tone changed without redoing the arithmetic.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { readStylesheet } from './support/readStylesheet';
import { join, resolve } from 'node:path';
import colors from 'tailwindcss/colors';
import { contrastRatio, luminance, toRgb } from '../appbuilder/utils/contrast';

// The test runs under jsdom, where import.meta.url is an http address and is no
// use as a path. Vitest works in the project directory - go from there.
const sourcePath = resolve(process.cwd(), 'src');
const css = readStylesheet('index.css');

/** Tailwind's 17 colour tones. index.css handles the grey families separately. */
const TONES = [
  'red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal',
  'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'
] as const;
type Tone = (typeof TONES)[number];

/** The standard for body text. Anything below is not good enough. */
const STANDARD = 4.5;

/** Inherited text colour when a surface sets none of its own (body rule). */
const INHERITED_TEXT_LIGHT = colors.gray[900];  // text-gray-900
const INHERITED_TEXT_DARK = colors.gray[100];   // dark:text-gray-100

/**
 * The background colours from index.css: html.dark :where(.bg-<tone>-<step>).
 * The hover variant sits in the same rule and thus gets the same value.
 */
const backgroundsFromCss = (): Map<string, string> => {
  const found = new Map<string, string>();
  const re = /html\.dark\s+:where\(\.bg-([a-z]+)-(50|100)\)[^{]*\{\s*background-color:\s*(#[0-9a-f]{6})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) found.set(`${m[1]}-${m[2]}`, m[3].toLowerCase());
  return found;
};

/** The text colours from index.css: html.dark :where(.text-<tone>-600, ...). */
const textColorsFromCss = (): Map<string, string> => {
  const found = new Map<string, string>();
  const re = /html\.dark\s+:where\((\.text-[a-z]+-\d00(?:,\s*\.text-[a-z]+-\d00)*)\)\s*\{\s*color:\s*(#[0-9a-f]{6})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    for (const cls of m[1].split(',')) {
      const s = /\.text-([a-z]+)-(\d00)/.exec(cls.trim());
      if (s) found.set(`${s[1]}-${s[2]}`, m[2].toLowerCase());
    }
  }
  return found;
};

const BACKGROUND = backgroundsFromCss();
const TEXT = textColorsFromCss();

/** Contrast without the null case - an unreadable colour would be a bug here. */
const k = (a: string, b: string): number => {
  const value = contrastRatio(a, b);
  if (value === null) throw new Error(`not measurable: ${a} on ${b}`);
  return value;
};

/** Colourfulness: distance of the strongest from the weakest channel, 0 is grey. */
const colourfulness = (color: string): number => {
  const rgb = toRgb(color)!;
  return Math.max(...rgb) - Math.min(...rgb);
};

describe('tone surfaces: the table is complete', () => {
  it('every tone has a background for -50 and for -100', () => {
    for (const tone of TONES) {
      expect(BACKGROUND.get(`${tone}-50`), `bg-${tone}-50 missing in index.css`).toBeTruthy();
      expect(BACKGROUND.get(`${tone}-100`), `bg-${tone}-100 missing in index.css`).toBeTruthy();
    }
  });

  it('every tone has a text colour for steps 600 to 900', () => {
    for (const tone of TONES) {
      for (const step of [600, 700, 800, 900]) {
        expect(TEXT.get(`${tone}-${step}`), `text-${tone}-${step} missing in index.css`).toBeTruthy();
      }
    }
  });

  /*
   * Thirty seconds because the full suite starves synchronous I/O: this test reads about 660 files and was measured at
   * 5.8 s under load. Vitest's 5 s default is meant for tests that never touch the disk.
   */
  it('no tone is used in the code that the table does not know', { timeout: 30_000 }, () => {
    // A central rule is only as good as its reach. Whoever writes bg-lime-50
    // tomorrow should find out here and not in dark mode.
    const files: string[] = [];
    const collect = (directory: string) => {
      for (const entry of readdirSync(directory)) {
        const path = join(directory, entry);
        if (statSync(path).isDirectory()) collect(path);
        else if (/\.(js|jsx|ts|tsx)$/.test(entry)) files.push(path);
      }
    };
    collect(sourcePath);

    const used = new Set<string>();
    const re = /\bbg-([a-z]+)-(50|100)\b/g;
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      let m: RegExpExecArray | null;
      while ((m = re.exec(content))) used.add(`${m[1]}-${m[2]}`);
    }

    // index.css handles the grey families separately (mapping them onto the
    // shell's surface values), and bg-opacity-50 only looks like a colour.
    const notAToneSurface = ['gray', 'slate', 'zinc', 'neutral', 'stone', 'opacity'];
    const uncovered = [...used]
      .filter((x) => !notAToneSurface.includes(x.split('-')[0]))
      .filter((x) => !BACKGROUND.has(x));
    expect(uncovered, `without a dark-mode background in index.css: ${uncovered.join(', ')}`).toEqual([]);
  });

  it('the rules sit in :where() - otherwise they would hijack every dark:bg-', () => {
    // Without :where() the rule would weigh 0-2-1 and would win against the
    // roughly 80 places that set their dark background themselves. The central
    // rule may fill gaps, not override decisions.
    const withoutWhere = css.match(/html\.dark\s+\.bg-(?!white|gray-50\b)[a-z]+-(?:50|100)\b/g) || [];
    expect(withoutWhere).toEqual([]);
  });
});

describe('tone surfaces: dark mode holds 4.5:1', () => {
  for (const tone of TONES) {
    it(`${tone}: the tone's text colour on both steps`, () => {
      const text = TEXT.get(`${tone}-800`)!;
      for (const step of ['50', '100'] as const) {
        const background = BACKGROUND.get(`${tone}-${step}`)!;
        expect(k(text, background), `${tone}-${step}`).toBeGreaterThanOrEqual(STANDARD);
      }
    });
  }

  it('the inherited dark-mode text colour holds on every background', () => {
    for (const tone of TONES) {
      for (const step of ['50', '100'] as const) {
        const background = BACKGROUND.get(`${tone}-${step}`)!;
        expect(k(INHERITED_TEXT_DARK, background), `${tone}-${step}`).toBeGreaterThanOrEqual(STANDARD);
      }
    }
  });

  it('the -50 surface stays the quieter of the two', () => {
    // In light mode -50 is the quiet hint and -100 the stronger surface. Dark
    // mode should not invert that ordering.
    for (const tone of TONES) {
      const quiet = luminance(toRgb(BACKGROUND.get(`${tone}-50`)!)!);
      const strong = luminance(toRgb(BACKGROUND.get(`${tone}-100`)!)!);
      expect(quiet, tone).toBeLessThan(strong);
    }
  });
});

describe('tone surfaces: the tone still carries meaning', () => {
  /*
   * The actual purpose, not the contrast figure: an error box has to be
   * recognisable as an error in dark mode too. If background and text were
   * grey, the test would be green and the application broken.
   */
  it('no background and no text colour slides into grey', () => {
    for (const tone of TONES) {
      for (const step of ['50', '100'] as const) {
        expect(colourfulness(BACKGROUND.get(`${tone}-${step}`)!), `background ${tone}-${step}`).toBeGreaterThanOrEqual(24);
      }
      expect(colourfulness(TEXT.get(`${tone}-800`)!), `text ${tone}`).toBeGreaterThanOrEqual(24);
    }
  });

  it('red, yellow and green stay distinguishable from each other', () => {
    // The three meaning-carrying tones must not collapse into one another in
    // dark mode - neither in the surface nor in the text.
    const pairs: [Tone, Tone][] = [['red', 'amber'], ['amber', 'green'], ['red', 'green']];
    for (const [a, b] of pairs) {
      expect(toRgb(BACKGROUND.get(`${a}-50`)!)).not.toEqual(toRgb(BACKGROUND.get(`${b}-50`)!));
      expect(toRgb(TEXT.get(`${a}-800`)!)).not.toEqual(toRgb(TEXT.get(`${b}-800`)!));
    }
  });
});

describe('tone surfaces: light mode stays as it was', () => {
  /*
   * The change only applies to dark mode. Even so the light half belongs in the
   * same table: otherwise nobody notices when one side is repaired and the
   * other one broken.
   */
  it("the tone's text colour (700 to 900) on both steps", () => {
    for (const tone of TONES) {
      for (const step of [50, 100] as const) {
        for (const textStep of [700, 800, 900] as const) {
          const value = k(colors[tone][textStep], colors[tone][step]);
          expect(value, `text-${tone}-${textStep} on bg-${tone}-${step}`).toBeGreaterThanOrEqual(STANDARD);
        }
      }
    }
  });

  it('the inherited light-mode text colour holds on every background', () => {
    for (const tone of TONES) {
      for (const step of [50, 100] as const) {
        expect(k(INHERITED_TEXT_LIGHT, colors[tone][step]), `${tone}-${step}`).toBeGreaterThanOrEqual(STANDARD);
      }
    }
  });
});

describe('tone surfaces: the fixed case', () => {
  it('this is how it stood before - light surface, light text', () => {
    // bg-red-50 stayed #fef2f2, text-red-800 became #fca5a5.
    expect(k('#fca5a5', colors.red[50])).toBeLessThan(2);
  });

  it('and this is how it stands now - both values come from the same table', () => {
    expect(k(TEXT.get('red-800')!, BACKGROUND.get('red-50')!)).toBeGreaterThanOrEqual(STANDARD);
  });
});
