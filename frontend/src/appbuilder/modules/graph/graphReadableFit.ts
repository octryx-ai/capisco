/** Below this zoom an auto-fitted graph draws its icons too small to read. */
const READABLE_ZOOM = 0.85;
/** Larger graphs keep the plain fit: growing their nodes would make them overlap. */
const MAX_NODES = 150;
const MAX_GROWTH = 1.8;

/**
 * How much nodes and captions grow after an auto-fit zoomed out, so icons stay readable: 1 when the fit is readable
 * already or the graph is too large to grow, else up to MAX_GROWTH.
 */
export const readableGrowth = (zoom: number, nodeCount: number): number => {
  if (!Number.isFinite(zoom) || zoom <= 0 || zoom >= READABLE_ZOOM || nodeCount > MAX_NODES || nodeCount < 2) return 1;
  return Math.round(Math.min(MAX_GROWTH, READABLE_ZOOM / zoom) * 20) / 20;
};
