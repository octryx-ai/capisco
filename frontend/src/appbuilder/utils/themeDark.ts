/**
 * Dark mode for light-only page themes: surfaces, text and borders take the app's dark values, semantic pairs keep
 * their hue as tints with lightened text (>= 4.5:1), and accents are lightened as far as contrast needs.
 * Applied only when the document is dark (see useThemeColorMode).
 */
import { useEffect, useState } from 'react';
import { contrastRatio, toRgb } from './contrast';
import type { ThemeTokens } from './theme';

/** The application's dark palette (index.css: --dark-page/-surface/-border, --cs-* dark). */
export const DARK_BASE = {
  page: '#0e1116',
  surface: '#161b22',
  sunken: '#10151c',
  border: '#2b313a',
  text: '#c9d1d9',
  heading: '#e6edf3',
  muted: '#8b949e',
  mapLand: '#222b36',
  mapBackground: '#10151c',
};

const hex = (rgb: number[]) => '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');

/** `weight` of `tone` over `base` (sRGB mix, like color-mix in srgb). */
export const mix = (tone: string | undefined, base: string, weight: number): string => {
  const a = toRgb(tone), b = toRgb(base);
  if (!a || !b) return base;
  return hex(a.map((c, i) => c * weight + b[i] * (1 - weight)));
};

/** Lighten `color` towards white until it reaches `minimum` contrast on `background`. */
export const liftForDark = (color: string | undefined, background: string, minimum = 4.5): string | undefined => {
  if (!toRgb(color)) return color;
  if ((contrastRatio(color, background) || 0) >= minimum) return color;
  for (let n = 1; n <= 20; n++) {
    const lifted = mix('#ffffff', color!, n / 20);
    if ((contrastRatio(lifted, background) || 0) >= minimum) return lifted;
  }
  return '#ffffff';
};

const PAIRS: Array<[bg: keyof ThemeTokens, text: keyof ThemeTokens, border?: keyof ThemeTokens]> = [
  ['concernBackground', 'concernText', 'concernBorder'],
  ['supportBackground', 'supportText', 'supportBorder'],
  ['noticeBackground', 'noticeText', 'noticeBorder'],
  ['badgeBackground', 'badgeText'],
  ['blueBackground', 'blueText'],
  ['tealBackground', 'tealText'],
  ['amberBackground', 'amberText'],
];

/** The dark counterpart of a (light) resolved theme. Pure; light input in, dark output out. */
export const darkThemeTokens = (tokens: ThemeTokens): ThemeTokens => {
  const t: any = { ...tokens };
  const s = DARK_BASE.surface;
  t.pageBackground = DARK_BASE.page;
  t.surfaceColor = s;
  t.surfaceSunken = DARK_BASE.sunken;
  t.textColor = DARK_BASE.text;
  t.headingColor = DARK_BASE.heading;
  t.mutedColor = DARK_BASE.muted;
  t.borderColor = DARK_BASE.border;
  for (const key of ['primaryColor', 'timelineColor', 'plannedColor'] as const) {
    if (t[key]) t[key] = liftForDark(t[key], s, 4.5);
  }
  for (const [bg, text, border] of PAIRS) {
    // The strong colour of a pair is its text; a light theme's background is a pale wash of it.
    const tone = toRgb(t[text]) ? t[text] : t[bg];
    if (!toRgb(tone)) continue;
    const background = mix(tone, s, 0.16);
    t[bg] = background;
    t[text] = liftForDark(tone, background, 4.5);
    if (border) t[border] = mix(tone, s, 0.35);
  }
  if (t.mapBackground) t.mapBackground = DARK_BASE.mapBackground;
  if (t.mapLand) t.mapLand = DARK_BASE.mapLand;
  if (t.mapStroke) t.mapStroke = DARK_BASE.page;
  if (t.mapLabel) t.mapLabel = DARK_BASE.text;
  for (const key of ['country1', 'country2', 'country3', 'country4', 'country5'] as const) {
    if (t[key]) t[key] = liftForDark(t[key], DARK_BASE.mapLand, 3);
  }
  return t as ThemeTokens;
};

/** Reference chips are a light wash of their colour; on a dark surface they need a stronger one. */
export const DARK_REFERENCE_FILL_FACTOR = 1.8;

const currentMode = (): 'light' | 'dark' =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';

/** Follows the theme switch (class "dark" on <html>) without a reload. */
export const useThemeColorMode = (): 'light' | 'dark' => {
  const [mode, setMode] = useState<'light' | 'dark'>(currentMode);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const observer = new MutationObserver(() => setMode(currentMode()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    setMode(currentMode());
    return () => observer.disconnect();
  }, []);
  return mode;
};

/** Theme tokens for the current mode: unchanged in light, translated in dark. */
export const forColorMode = (tokens: ThemeTokens, mode: 'light' | 'dark'): ThemeTokens =>
  mode === 'dark' ? darkThemeTokens(tokens) : tokens;

const isNeutral = (color: string | undefined) => {
  const c = toRgb(color);
  return !c || Math.max(...c) - Math.min(...c) < 24;
};

/** The saturated colour a pale wash was made from: pushed away from white, 4x. */
const deepen = (color: string): string => {
  const c = toRgb(color)!;
  return Math.min(...c) < 160 ? color : hex(c.map((v) => 255 - (255 - v) * 4));
};

/**
 * A light-mode coloured chip or cell, turned into a dark tint of the same hue with readable (>= 4.5:1) text in dark mode.
 * Light mode returns the input unchanged.
 */
export const chipColors = (
  background: string | undefined,
  text: string | undefined,
  mode: 'light' | 'dark',
  surface: string = DARK_BASE.surface,
): { background?: string; color?: string } => {
  if (mode !== 'dark' || !toRgb(background)) return { background, color: text };
  // The hue lives in the coloured one of the two; a pale background needs a stronger share.
  const tone = !isNeutral(text) ? text! : deepen(background!);
  const tinted = mix(tone, surface, 0.2);
  return { background: tinted, color: liftForDark(tone, tinted, 4.5) };
};
