import React, { useContext } from 'react';

/**
 * The scale the editor canvas is drawn at (Fit / zoom; 1 in the viewer).
 * Grids and resize handles divide pointer movement by it, so dragging stays exact when the page is shown smaller than it is.
 */
export const CanvasScaleContext = React.createContext(1);

export const useCanvasScale = (): number => {
  const scale = useContext(CanvasScaleContext);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
};

/**
 * The device width the editor simulates (1440 / 1280 / 768 / 390), or null for
 * the page's real width. Containers that the viewer stacks on narrow screens
 * stack in the editor too when the simulated device is that narrow, so the
 * phone preview shows what a phone shows.
 */
export const CanvasDeviceContext = React.createContext<number | null>(null);
export const useCanvasDevice = (): number | null => useContext(CanvasDeviceContext);
