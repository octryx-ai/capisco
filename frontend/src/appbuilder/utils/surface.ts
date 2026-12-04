import React from 'react';
import { textOnBackground, TEXT_DARK, toRgb } from './contrast';

/**
 * Tile surface colours in dark mode: only neutral tones (channels close together) are converted, coloured ones stay.
 * That covers the defaults and hand-typed greys without a list.
 */

/**
 * The dark palette, taken from AG Grid's `colorSchemeDark` so tables and tiles look like one piece.
 * Measured: background #2b2b2b, header #363636, border = 15% white, foreground #FFF.
 */
export const DARK = {
  /** Base surface of a tile - synced with --cs-surface / --dark-surface. */
  base: '#161b22',
  /** Raised (header, bars) - synced with --cs-surface-raised. */
  raised: '#1c2128',
  /** Alternating row: the fine step in between. */
  alternate: '#191f27',
  /** The page behind the tiles, synced with --cs-page / --dark-page. */
  page: '#0e1116',
  border: '#2b313a',
  text: '#e6edf3',
  textMuted: '#8b949e'
} as const;

/**
 * Text on a light tone surface (selection, warning, error, match), which stays light in both modes.
 * Uses the fixed dark heading colour, since `--apb-text` would be unreadable there in dark mode.
 */
export const TEXT_ON_TONE = '#16181d';

/** Is dark mode active? Tailwind sets the class "dark" for it. */
export const isDarkMode = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

// Colour parsing lives in utils/contrast - one place where new formats
// (e.g. hsl) can be added once instead of in four.


/**
 * Neutral means: no perceptible colour cast. A distance of 18 out of 255
 * between the brightest and darkest channel lets slight greys through
 * (including the blueish ones of the Tailwind palette such as #f9fafb) but
 * keeps everything coloured out - a pale yellow like #f9edd6 has a distance
 * of 56.
 */
const isNeutral = (r: number, g: number, b: number): boolean =>
  Math.max(r, g, b) - Math.min(r, g, b) <= 24;

/**
 * The surface colour for dark mode: light neutral tones are mirrored, keeping the gradation between header and rows.
 * @param color the configured colour
 * @param dark  whether dark mode is active (passed in so React notices the switch)
 */
export const surfaceColor = (color: string | undefined, dark: boolean): string | undefined => {
  if (!color || !dark) return color;
  const rgb = toRgb(color);
  if (!rgb) return color;
  const [r, g, b] = rgb;
  if (!isNeutral(r, g, b)) return color; // deliberately chosen colour

  const brightness = (r + g + b) / 3;
  if (brightness < 200) return color; // already dark or mid: do nothing

  // The lightest tone is the base, the slightly tinted ones are the raised
  // surfaces - the same gradation as in the table, just inverted.
  if (brightness >= 252) return DARK.base;      // white -> cell background
  if (brightness >= 246) return DARK.raised;    // hint of grey -> header row
  return DARK.alternate;                        // light grey -> alternating row
};

/** Border colour in dark mode: light lines do not disappear, they glow. */
export const borderColor = (color: string | undefined, dark: boolean): string | undefined => {
  if (!color || !dark) return color;
  const rgb = toRgb(color);
  if (!rgb) return color;
  const [r, g, b] = rgb;
  if (!isNeutral(r, g, b)) return color;
  return (r + g + b) / 3 >= 200 ? DARK.border : color;
};

/**
 * The resolved value of a root CSS variable (e.g. "--apb-primary").
 * Lets code compute a matching text colour for theme-based backgrounds.
 */
export const cssColor = (name: string, fallback: string): string => {
  if (typeof document === 'undefined' || !document.documentElement) return fallback;
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  } catch (_e) {
    return fallback;
  }
};

/**
 * Dark mode as a hook - for components that colour their surfaces themselves.
 * The class on the root element changes without React being involved, hence
 * the observer.
 */
export const useDarkMode = (): boolean => {
  const [dark, setDark] = React.useState(isDarkMode);
  React.useEffect(() => {
    const observer = new MutationObserver(() => setDark(isDarkMode()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
};

/**
 * Background plus matching text colour, the text colour coming from `utils/contrast` like in tables and charts.
 * If the background cannot be judged (gradient, colour name), the dark text colour stays.
 */
export const surfaceStyle = (color: string, dark: boolean): { backgroundColor: string; color: string } => {
  const background = surfaceColor(color, dark) || color;
  return { backgroundColor: background, color: textOnBackground(background) ?? TEXT_DARK };
};

/**
 * A dark-mode TEXT colour: dark text colours are lightened by brightness, keeping hue and saturation; light ones stay.
 * Not to be merged with {@link textOnBackground}, which maps a background to one of two text colours.
 */
export const textColor = (color: string | undefined, dark: boolean): string | undefined => {
  if (!color || !dark) return color;
  const rgb = toRgb(color);
  if (!rgb) return color;
  let [r, g, b] = rgb;

  const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (brightness > 0.6) return color; // already light enough

  if (isNeutral(r, g, b)) {
    // Greys: mirror onto the light side
    return brightness < 0.25 ? DARK.text : DARK.textMuted;
  }

  // Coloured: raise the brightness, keep the hue. The factor also brings very
  // dark tones (dark green #15603f) into a readable range without washing
  // them out.
  const target = 0.72;
  const factor = target / Math.max(brightness, 0.08);
  const lift = (c: number) => Math.round(Math.min(255, c * factor + (255 - 255 / factor) * 0.25));
  r = lift(r); g = lift(g); b = lift(b);
  return `rgb(${r}, ${g}, ${b})`;
};
