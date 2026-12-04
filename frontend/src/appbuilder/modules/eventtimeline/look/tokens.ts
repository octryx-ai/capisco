/**
 * The shared look of the timeline widgets (event timeline styles lanes, track and card; the outline look of
 * the vertical timeline and the record milestones). The same design language as the graph styles: the house
 * typeface, the application accent for focus and selection, neutral greys for lines, soft tints, and a
 * status shown by colour AND shape (disc with "!"
 */
import type { VizTheme } from '../../../viz/theme';
import { GRAPH_FONT, accentColor, edgeInk, statusLevel, statusTone, strokeTone, StatusLevel } from '../../graph/graphPresets';

export type { StatusLevel };
export { statusLevel, statusTone, strokeTone, accentColor };

/** The house typeface first; the system stack when a page does not load it. */
export const TL_FONT = GRAPH_FONT;

/** Lines that carry no meaning (axis, stems, connectors): quiet neutral, never a hue. */
export const neutralInk = edgeInk;

/** Soft tint behind every second day (zebra), so a day reads as a block. */
export const dayTint = (theme: Pick<VizTheme, 'mode'>): string => (theme.mode === 'dark' ? 'rgba(255,255,255,0.025)' : 'rgba(22,24,29,0.022)');

/** Hairline of a card or pill border. */
export const hairline = (theme: Pick<VizTheme, 'mode' | 'axis'>): string => (theme.mode === 'dark' ? theme.axis : '#d5d9e0');

/** Shadow of a lifted card or tooltip (none in dark mode, the border carries it there). */
export const liftShadow = (theme: Pick<VizTheme, 'mode'>): string =>
  theme.mode === 'dark' ? 'none' : '0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.08)';

/** Order of the levels when nothing else is configured: the calm ones first, critical last (nearest the axis). */
export const LEVEL_RANK: Record<StatusLevel, number> = { good: 0, mark: 1, warning: 2, critical: 3 };

/** The worst level of a set (a bundle with one critical event is a critical bundle). */
export const worstLevel = (levels: Iterable<StatusLevel>): StatusLevel => {
  let worst: StatusLevel = 'mark';
  let seen = false;
  for (const level of levels) {
    if (!seen || LEVEL_RANK[level] > LEVEL_RANK[worst]) worst = level;
    seen = true;
  }
  return worst;
};

export interface CategoryLook {
  /** Colour of shapes and rings. */
  color: string;
  /** Status level from the category's words (or its colour) - picks the SHAPE. */
  level: StatusLevel;
  /** Legend text. */
  label: string;
}

/**
 * Look of each category in the styled timelines. An explicit colour (inline
 * map: a status token or a CSS colour; mapping list) wins; otherwise a status
 * category takes the house status colour of its level (approved = good,
 * pending = warning, blocked = critical) and anything else a palette slot,
 * toned down like the graph's type colours.
 */
export function categoryLooks(
  categories: string[],
  explicit: (category: string) => { color?: string | null; label?: string } | undefined,
  theme: Pick<VizTheme, 'mode' | 'status' | 'categorical'>,
  palette: (index: number) => string
): Map<string, CategoryLook> {
  const out = new Map<string, CategoryLook>();
  let slot = 0;
  categories.forEach(category => {
    const given = explicit(category);
    const color = given?.color || null;
    const level = statusLevel(category, color || undefined);
    const tone = color || (level !== 'mark' ? statusTone(level, theme, '') : strokeTone(palette(slot++), theme.mode));
    out.set(category, { color: tone, level, label: given?.label || category });
  });
  return out;
}
