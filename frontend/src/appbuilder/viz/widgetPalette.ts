import type { VizTheme } from './theme';
import { mixColor } from '../modules/vizkit/colors';

/**
 * A widget's own palette (property `palette`): a palette name, one colour, or a comma separated list of colours. A list
 * also replaces the categorical slots; every form sets the sequential ramp, so heatmaps and maps can follow the page.
 */
export const PALETTE_NAMES = ['blue', 'green', 'teal', 'red', 'orange', 'purple', 'grey', 'accent'] as const;

const BASES: Record<string, string> = {
  green: '#1c7a52',
  teal: '#0f766e',
  red: '#c02f2f',
  orange: '#c2410c',
  purple: '#6d28d9',
  grey: '#4a5058'
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const STEPS = 13;

/** #rgb -> #rrggbb; anything that is no hex colour -> null. */
const fullHex = (raw: string): string | null => {
  const v = raw.trim();
  if (!HEX.test(v)) return null;
  return v.length === 4 ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toLowerCase() : v.toLowerCase();
};

/** The colours of a palette text in their order; empty when it names no colour. */
export const paletteColors = (raw: unknown): string[] =>
  typeof raw === 'string' ? raw.split(',').map(fullHex).filter((c): c is string => c !== null) : [];

/** Evenly spaced colours along the stops (at least two). */
const along = (stops: string[], count: number): string[] =>
  Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * (stops.length - 1);
    const at = Math.min(stops.length - 2, Math.floor(t));
    return mixColor(stops[at], stops[at + 1], t - at);
  });

/** A single-hue ramp from the surface's side to a strong tone of `base`, in the theme's reading order. */
const rampOf = (base: string, theme: VizTheme): string[] => {
  if (theme.mode === 'dark') return along([mixColor(theme.surface, base, 0.35), base, mixColor(base, '#ffffff', 0.55)], STEPS);
  return along([mixColor('#ffffff', base, 0.18), base, mixColor(base, '#000000', 0.45)], STEPS);
};

/** The sequential ramp a palette text asks for; null keeps the theme's own ramp. */
export const sequentialRamp = (raw: unknown, theme: VizTheme): string[] | null => {
  const name = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!name || name === 'blue') return null;
  if (name === 'accent') return rampOf(theme.categorical[0], theme);
  if (BASES[name]) return rampOf(BASES[name], theme);
  const colors = paletteColors(raw);
  if (colors.length === 1) return rampOf(colors[0], theme);
  return colors.length > 1 ? along(colors, STEPS) : null;
};

/** The theme with a widget's palette applied: the sequential (and ordinal) ramp, and the categorical slots for a list. */
export const paletteTheme = (theme: VizTheme, raw: unknown): VizTheme => {
  const ramp = sequentialRamp(raw, theme);
  const list = paletteColors(raw);
  if (!ramp && list.length < 2) return theme;
  return {
    ...theme,
    ...(ramp ? { sequential: ramp, ordinal: ramp.slice(5, 12) } : {}),
    ...(list.length >= 2 ? { categorical: list } : {})
  };
};
