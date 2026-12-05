import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../types';
import { CornerResizeHandle, type FlowSizeChange, type FlowWidthSizing } from './CornerResizeHandle';
import { useCanvasScale } from './canvasScale';

const FlowHeightContext = createContext<{ ref: RefObject<HTMLDivElement>; fixed: boolean } | null>(null);
const positive = (value: unknown) => (Number.isFinite(value) && Number(value) > 0 ? Number(value) : undefined);
export function flowHeightBounds(component: ContainerComponent) {
  const min = positive(component.minHeight) ?? 48;
  const max = positive(component.maxHeight) ?? Math.max(4096, component.flowHeight ?? component.gridHeight ?? 0, min);
  return { min, max };
}

/** Only a completed gesture authors a height; natural layouts are never migrated on mount. */
export function useFlowSizing(component: ContainerComponent, enabled: boolean, commit?: (change: FlowSizeChange) => void, width?: FlowWidthSizing) {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const scale = useCanvasScale();
  const height = preview ?? positive(component.flowHeight);
  const bounds = flowHeightBounds(component);
  // Drawn height / canvas scale = layout height (the editor canvas may be scaled).
  const measure = () =>
    Math.round((contentRef.current?.getBoundingClientRect().height || 0) / scale || component.flowHeight || component.gridHeight || bounds.min);
  const fixed = height !== undefined;
  const context = useMemo(() => ({ ref: contentRef, fixed }), [fixed]);
  useLayoutEffect(() => {
    const element = contentRef.current;
    if (!enabled || !element) return;
    const measure = () => {
      const next = Math.round(element.getBoundingClientRect().height / scale);
      if (next > 0) setMeasuredHeight(previous => (previous === next ? previous : next));
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    measure();
    return () => observer?.disconnect();
  }, [enabled, scale]);
  const grip =
    enabled && commit && component.resizable !== false && (bounds.max > bounds.min || width) ? (
      <CornerResizeHandle
        label={t('editor.resizeComponentSize', { defaultValue: 'Resize component' })}
        height={component.flowHeight ?? measuredHeight ?? component.gridHeight ?? bounds.min}
        measureHeight={measure}
        bounds={bounds}
        width={width}
        onPreview={setPreview}
        onCommit={commit}
      />
    ) : null;
  return { height, contentRef, grip, context };
}

export const FlowHeightProvider = FlowHeightContext.Provider;

/** True inside a page tile without a fixed height: the tile is as high as its content. */
export function useGrowsWithContent(): boolean {
  const boundary = useContext(FlowHeightContext);
  return boundary !== null && !boundary.fixed;
}

/** A table fills an explicitly sized content area, including its own header and filters. */
export function useFlowGridHeight(gridRef: RefObject<HTMLDivElement>, layoutKey: string) {
  const boundary = useContext(FlowHeightContext);
  const scale = useCanvasScale();
  const [height, setHeight] = useState<number | null>(null);
  // Passive effect: on a published initial mount the ancestor's ref is attached
  // after this child's layout effects. Do not depend on a later data reload.
  useEffect(() => {
    const frame = boundary?.ref.current,
      grid = gridRef.current;
    if (!boundary?.fixed || !frame || !grid) return;
    let scheduled: number | undefined;
    const measure = () => {
      const padding = parseFloat(getComputedStyle(frame).paddingBottom) || 0;
      // Screen distance / canvas scale = layout distance.
      const next = Math.max(100, Math.floor((frame.getBoundingClientRect().bottom - grid.getBoundingClientRect().top) / scale - padding));
      setHeight(previous => (previous === next ? previous : next));
    };
    const schedule = () => {
      if (scheduled !== undefined) return;
      scheduled = requestAnimationFrame(() => {
        scheduled = undefined;
        measure();
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(frame);
    if (grid.parentElement) observer?.observe(grid.parentElement);
    window.addEventListener('resize', schedule);
    measure();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      if (scheduled !== undefined) cancelAnimationFrame(scheduled);
    };
  }, [boundary, gridRef, layoutKey, scale]);
  return boundary?.fixed ? height : null;
}
