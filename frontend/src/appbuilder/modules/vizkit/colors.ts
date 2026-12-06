import type { VizTheme } from '../../viz/theme';
import { stableSlot } from '../../viz/stableColors';

/**
 * Categorical colour of a value: by value (the same slot on every chart of the
 * page, viz/stableColors) or by its fixed position in the immutable list.
 */
export const categoryColor = (theme: VizTheme, value: string, index: number, stable: boolean, pageId?: number | null): string => {
  const palette = theme.categorical;
  if (!palette.length) return theme.ink.muted;
  return stable ? palette[stableSlot(`page:${pageId ?? 'current'}`, value, palette.length)] : palette[index % palette.length];
};

/** The colour a colorMap fixes for a value, status tokens resolved through the theme; undefined = not pinned. */
export const pinnedColor = (theme: VizTheme, map: Record<string, string>, value: string): string | undefined => {
  const pinned = map[value];
  return pinned ? (theme.status as Record<string, string>)[pinned] || pinned : undefined;
};

/** A category's colour: pinned by the colorMap when it names the value, else its palette slot. */
export const valueColor = (
  theme: VizTheme,
  map: Record<string, string>,
  value: string,
  index: number,
  stable = false,
  pageId?: number | null
): string => pinnedColor(theme, map, value) ?? categoryColor(theme, value, index, stable, pageId);

/** #rrggbb + alpha -> rgba(); anything else is returned unchanged. */
export const withAlpha = (hex: string, alpha: number): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
};

/**
 * Quantised sequential scale: value -> one step of the theme's single-hue ramp.
 * `steps` classes between min and max (equal width); the legend draws the same
 * classes, so a reader can name the class of every cell.
 */
export interface SequentialScale {
  min: number;
  max: number;
  steps: number;
  color: (v: number) => string;
  /** class boundaries, steps + 1 values */
  edges: number[];
  /** colour of each class */
  swatches: string[];
}

export const sequentialScale = (theme: VizTheme, values: number[], steps = 5, minOverride?: number): SequentialScale => {
  const finite = values.filter(Number.isFinite);
  const lo = minOverride ?? (finite.length ? Math.min(0, ...finite) : 0);
  const hi = finite.length ? Math.max(...finite) : 1;
  const max = hi > lo ? hi : lo + 1;
  const n = Math.max(2, Math.min(9, steps));
  const ramp = theme.sequential;
  // the ramp runs from the surface's side (light: lightest first, dark: darkest first); its first step would
  // vanish into the surface and is left for "no value"
  const usable = ramp.slice(1);
  const swatches = Array.from({ length: n }, (_, i) => usable[Math.round((i / (n - 1)) * (usable.length - 1))]);
  const edges = Array.from({ length: n + 1 }, (_, i) => lo + ((max - lo) * i) / n);
  const color = (v: number) => {
    if (!Number.isFinite(v)) return theme.plane;
    const idx = Math.min(n - 1, Math.max(0, Math.floor(((v - lo) / (max - lo)) * n)));
    return swatches[idx];
  };
  return { min: lo, max, steps: n, color, edges, swatches };
};

/** Linear mix of two #rrggbb colours (t = 0 -> a, 1 -> b); anything else returns a. */
export const mixColor = (a: string, b: string, t: number): string => {
  const pa = /^#([0-9a-f]{6})$/i.exec(a.trim());
  const pb = /^#([0-9a-f]{6})$/i.exec(b.trim());
  if (!pa || !pb) return a;
  const ca = parseInt(pa[1], 16);
  const cb = parseInt(pb[1], 16);
  const k = Math.max(0, Math.min(1, t));
  const ch = (shift: number) => Math.round(((ca >> shift) & 255) * (1 - k) + ((cb >> shift) & 255) * k);
  return `#${[16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('')}`;
};
