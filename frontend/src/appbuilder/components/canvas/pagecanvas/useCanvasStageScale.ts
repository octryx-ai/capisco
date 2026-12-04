import React, { useEffect, useMemo, useState } from 'react';
import { resolveCanvasMaxWidth } from '../../../constants/grid';
import type { CanvasViewportPreset, CanvasZoomPreset } from '../../../store';

/** Rail (236) + content padding (2 x 24) the shell puts around a page in the viewer. */
const VIEWER_CHROME = 236 + 48;
const viewerPageWidth = () => (typeof window === 'undefined' ? 1280 : Math.max(320, window.innerWidth - VIEWER_CHROME));

const VIEWPORT_WIDTHS: Record<CanvasViewportPreset, number | null> = {
  fluid: null,
  desktop: 1440,
  laptop: 1280,
  tablet: 768,
  mobile: 390
};

type StageScaleParams = {
  stageRef: React.RefObject<HTMLDivElement>;
  editMode: boolean;
  canvasViewport: CanvasViewportPreset;
  canvasZoom: CanvasZoomPreset;
  canvasMaxWidth?: string;
  canvasMaxWidthType?: string;
};

/** Editor stage geometry: simulated device or real viewer width, zoom/fit scale and the scaled frame offset. */
export const useCanvasStageScale = ({ stageRef, editMode, canvasViewport, canvasZoom, canvasMaxWidth, canvasMaxWidthType }: StageScaleParams) => {
  const [stageWidth, setStageWidth] = useState<number>(0);

  // Track the outer canvas viewport width for an accurate Fit zoom.
  useEffect(() => {
    const outer = stageRef.current;
    if (!outer) return undefined;
    const measure = () => setStageWidth(outer.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(outer);
    return () => ro.disconnect();
  }, []);

  // "Fluid" in the editor is the page's viewer width, scaled down, so multi-column sections wrap as in the viewer.
  const [viewerWidth, setViewerWidth] = useState<number>(viewerPageWidth);
  useEffect(() => {
    const update = () => setViewerWidth(viewerPageWidth());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const deviceWidth = editMode ? VIEWPORT_WIDTHS[canvasViewport] ?? null : null;
  const stageInner = stageWidth ? Math.max(320, stageWidth - 48) : 0;
  // The page's own max width applies to the viewer width, resolved to pixels (CSS 100% would squeeze it into the stage).
  const pageWidth = useMemo(() => {
    const { value, unit } = resolveCanvasMaxWidth(canvasMaxWidth, canvasMaxWidthType);
    const n = parseFloat(value);
    if (!Number.isFinite(n) || n <= 0) return viewerWidth;
    if (unit === '%') return Math.round(viewerWidth * Math.min(100, n) / 100);
    if (unit === 'vw') return Math.min(viewerWidth, Math.round(window.innerWidth * n / 100));
    return Math.min(viewerWidth, Math.round(n));
  }, [canvasMaxWidth, canvasMaxWidthType, viewerWidth]);
  const fluidRealWidth = editMode && canvasViewport === 'fluid' && stageInner > 0 && stageInner < pageWidth ? pageWidth : null;
  const simulatedWidth = deviceWidth ?? fluidRealWidth;
  const effectiveScale = useMemo(() => {
    if (!editMode) return 1;
    const targetW = simulatedWidth ?? 1280;
    const fitScale = Math.min(1, Math.max(0.45, Math.round(((stageInner || targetW) / targetW) * 100) / 100));
    if (canvasZoom === 'fit') return fitScale;
    // A fluid page at its real width never overflows the stage: the chosen zoom is an upper bound.
    if (fluidRealWidth) return Math.min(canvasZoom / 100, fitScale);
    return canvasZoom / 100;
  }, [editMode, canvasZoom, simulatedWidth, stageInner, fluidRealWidth]);
  const scaledFrame = simulatedWidth && effectiveScale !== 1
    ? { width: simulatedWidth, offset: Math.max(0, Math.round(((stageInner || simulatedWidth) - simulatedWidth * effectiveScale) / 2)) }
    : null;

  return { deviceWidth, fluidRealWidth, simulatedWidth, effectiveScale, scaledFrame };
};
