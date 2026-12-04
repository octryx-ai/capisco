import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../contrast';
import { WORKBENCH_TOKENS, resolveThemeTokens } from '../theme';
import { DARK_BASE, chipColors, darkThemeTokens, forColorMode, liftForDark, mix } from '../themeDark';

const workbench = resolveThemeTokens('workbench');
const PAIRS = [
  ['concernBackground', 'concernText'],
  ['supportBackground', 'supportText'],
  ['noticeBackground', 'noticeText'],
  ['badgeBackground', 'badgeText'],
  ['blueBackground', 'blueText'],
  ['tealBackground', 'tealText'],
  ['amberBackground', 'amberText']
] as const;

describe('themeDark', () => {
  it('leaves light mode untouched', () => {
    expect(forColorMode(workbench, 'light')).toBe(workbench);
    expect(forColorMode(WORKBENCH_TOKENS, 'light')).toEqual(WORKBENCH_TOKENS);
  });

  it('does not mutate the light tokens', () => {
    const before = JSON.stringify(WORKBENCH_TOKENS);
    darkThemeTokens(WORKBENCH_TOKENS);
    expect(JSON.stringify(WORKBENCH_TOKENS)).toBe(before);
  });

  it('puts the page on the application dark surfaces', () => {
    const d = darkThemeTokens(WORKBENCH_TOKENS);
    expect(d.pageBackground).toBe(DARK_BASE.page);
    expect(d.surfaceColor).toBe(DARK_BASE.surface);
    expect(contrastRatio(d.textColor, d.surfaceColor)!).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(d.headingColor, d.surfaceColor)!).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PAIRS)('%s is a dark tint and its text reads at >= 4.5:1', (bg, text) => {
    const d: any = darkThemeTokens(WORKBENCH_TOKENS);
    if (!(WORKBENCH_TOKENS as any)[text] && !(WORKBENCH_TOKENS as any)[bg]) return;
    expect(contrastRatio(d[bg], '#000000')!).toBeLessThan(2.2); // stays dark
    expect(contrastRatio(d[text], d[bg])!).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps accents readable on the dark surface', () => {
    const d = darkThemeTokens(WORKBENCH_TOKENS);
    if (d.primaryColor) expect(contrastRatio(d.primaryColor, DARK_BASE.surface)!).toBeGreaterThanOrEqual(4.5);
  });

  it('mixes and lifts like color-mix', () => {
    expect(mix('#ffffff', '#000000', 0.5)).toBe('#808080');
    expect(mix(undefined, '#123456', 0.5)).toBe('#123456');
    const lifted = liftForDark('#1f3a93', DARK_BASE.surface)!;
    expect(contrastRatio(lifted, DARK_BASE.surface)!).toBeGreaterThanOrEqual(4.5);
    expect(liftForDark('#ffffff', DARK_BASE.surface)).toBe('#ffffff');
  });
});

describe('chipColors', () => {
  it('returns light chips unchanged', () => {
    expect(chipColors('#f6dfd8', '#16181d', 'light')).toEqual({ background: '#f6dfd8', color: '#16181d' });
    expect(chipColors(undefined, '#c02f2f', 'dark')).toEqual({ background: undefined, color: '#c02f2f' });
  });
  it.each([
    ['#f6dfd8', '#16181d'], // pale score stop with dark text
    ['#e3f4e8', '#1c7a52'], // mapping badge: pale green, green text
    ['#c02f2f', '#ffffff'] // strong stop with white text
  ])('dark chip for %s / %s stays dark and reads at >= 4.5:1', (bg, fg) => {
    const c = chipColors(bg, fg, 'dark');
    expect(contrastRatio(c.background, '#000000')!).toBeLessThan(2.6);
    expect(contrastRatio(c.color, c.background)!).toBeGreaterThanOrEqual(4.5);
  });
});
