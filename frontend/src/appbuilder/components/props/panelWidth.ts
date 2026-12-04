import { readStored, writeStored } from './storage';

/** Width of the right sidebar (properties / page settings), in px. */
export const PANEL_WIDTH = { default: 420, min: 320, max: 640 } as const;

const KEY = 'panelWidth';

export function clampPanelWidth(width: number): number {
  if (!Number.isFinite(width)) return PANEL_WIDTH.default;
  return Math.round(Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, width)));
}

/** The width the viewer last dragged to, or the default. */
export function loadPanelWidth(): number {
  const stored = Number(readStored(KEY));
  return stored ? clampPanelWidth(stored) : PANEL_WIDTH.default;
}

export function savePanelWidth(width: number): void {
  writeStored(KEY, String(clampPanelWidth(width)));
}
