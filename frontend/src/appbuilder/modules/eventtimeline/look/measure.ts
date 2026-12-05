import { TL_FONT } from './tokens';

/**
 * Width of a text in the house typeface (canvas, cached). Without a canvas
 * (tests) an estimate that errs on the large side.
 */
let context: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

export const measureText = (text: string, size = 11, weight = 500): number => {
  if (!text) return 0;
  const key = `${size}|${weight}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (context === undefined) {
    try { context = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null; } catch { context = null; }
  }
  let width = 0;
  if (context) {
    context.font = `${weight} ${size}px ${TL_FONT}`;
    width = context.measureText(text).width;
  }
  if (!(width > 0)) width = text.length * size * 0.58;
  if (cache.size > 5000) cache.clear();
  cache.set(key, width);
  return width;
};

/** A text cut to a width with an ellipsis. */
export const fitText = (text: string, width: number, size = 11, weight = 500): string => {
  if (measureText(text, size, weight) <= width) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measureText(text.slice(0, mid).trimEnd() + '…', size, weight) <= width) lo = mid; else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + '…' : '…';
};

/** A band label inside its band: whole when it fits, otherwise shortened; null when fewer than three letters fit. */
export const fitBandLabel = (text: string, room: number, size: number, weight: number): string | null => {
  if (!(room > 0)) return null;
  const fitted = fitText(text, room, size, weight);
  return fitted.replace('…', '').trim().length >= 3 ? fitted : null;
};
