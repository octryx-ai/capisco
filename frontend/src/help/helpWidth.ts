import { useCallback, useEffect, useState } from 'react';

/**
 * How wide the help panel is: the reader drags its left edge, and the width is kept per user in this browser. Without
 * storage the panel starts at the default again.
 */
export const HELP_WIDTH_MIN = 320;
export const HELP_WIDTH_DEFAULT = 420;
/** Never more than this share of the window - the page beside it has to stay usable. */
export const HELP_WIDTH_MAX_SHARE = 0.7;
/** One arrow key press; with Shift four times as much. */
export const HELP_WIDTH_STEP = 16;

const KEY_PREFIX = 'capisco.help.width';
export const helpWidthKey = (user?: string | null) => (user ? `${KEY_PREFIX}.${user}` : KEY_PREFIX);

/** The widest the panel may be in a window this wide - and never narrower than the minimum. */
export const maxHelpWidth = (viewport: number) =>
  Math.max(HELP_WIDTH_MIN, Math.floor((Number.isFinite(viewport) ? viewport : 0) * HELP_WIDTH_MAX_SHARE));

export const clampHelpWidth = (width: number, viewport: number) => {
  const w = Number.isFinite(width) ? Math.round(width) : HELP_WIDTH_DEFAULT;
  return Math.min(maxHelpWidth(viewport), Math.max(HELP_WIDTH_MIN, w));
};

export function readHelpWidth(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const n = raw == null ? NaN : Number(raw);
    return Number.isFinite(n) && n > 0 ? n : HELP_WIDTH_DEFAULT;
  } catch {
    return HELP_WIDTH_DEFAULT;
  }
}

export function storeHelpWidth(key: string, width: number | null) {
  try {
    if (width == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, String(Math.round(width)));
  } catch { /* no storage: the width lasts as long as the page */ }
}

const viewportWidth = () => (typeof window === 'undefined' ? 1280 : window.innerWidth || 1280);

/**
 * The panel width the reader chose, held inside what the window allows; the wish itself is kept, so a window narrowed
 * and widened again restores it. Returns `width`, the current `max`, `set(px, persist)` and `reset()`.
 */
export function useHelpWidth(user?: string | null) {
  const key = helpWidthKey(user);
  const [wanted, setWanted] = useState(() => readHelpWidth(key));
  const [viewport, setViewport] = useState(viewportWidth);
  useEffect(() => { setWanted(readHelpWidth(key)); }, [key]);
  useEffect(() => {
    const onResize = () => setViewport(viewportWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const width = clampHelpWidth(wanted, viewport);
  const set = useCallback((px: number, persist = true) => {
    const next = clampHelpWidth(px, viewportWidth());
    setWanted(next);
    if (persist) storeHelpWidth(key, next);
  }, [key]);
  const reset = useCallback(() => { setWanted(HELP_WIDTH_DEFAULT); storeHelpWidth(key, null); }, [key]);
  return { width, min: HELP_WIDTH_MIN, max: maxHelpWidth(viewport), set, reset };
}
