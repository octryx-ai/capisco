import { createContext, useContext, useLayoutEffect, type RefObject } from 'react';
import type { Measure } from './flow';

/**
 * Blocks report their natural size where they are drawn (no second, hidden rendering): the document collects the
 * sizes, paginates again when one changed by more than a pixel, and so converges in a frame or two.
 */
export interface MeasureSink {
  block: (key: string, height: number, lineHeight?: number) => void;
  table: (key: string, part: TablePart) => void;
}

export interface TablePart { caption?: number; header?: number; count?: number; total?: number; rows?: Record<number, number> }

export const MeasureContext = createContext<MeasureSink | null>(null);
export const useMeasureSink = () => useContext(MeasureContext);

/** Layout height, unaffected by the screen zoom (a transform). */
export const layoutHeight = (element: HTMLElement): number => element.offsetHeight;

const lineHeightOf = (element: HTMLElement): number | undefined => {
  if (typeof getComputedStyle !== 'function') return undefined;
  const style = getComputedStyle(element);
  const line = parseFloat(style.lineHeight);
  if (Number.isFinite(line) && line > 0) return line;
  const font = parseFloat(style.fontSize);
  return Number.isFinite(font) && font > 0 ? font * 1.45 : undefined;
};

/** Reports the natural height of `ref` (and its line height) whenever it changes. */
export const useBlockMeasure = (key: string, ref: RefObject<HTMLElement>, enabled = true) => {
  const sink = useMeasureSink();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!sink || !element || !enabled) return undefined;
    const report = () => {
      const first = element.firstElementChild as HTMLElement | null;
      sink.block(key, layoutHeight(element), first ? lineHeightOf(first) : lineHeightOf(element));
    };
    report();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [sink, key, ref, enabled]);
};

/** Merges measured table parts into a full Measure (unmeasured rows: `guess` px). */
export const tableMeasure = (part: TablePart, guess = 22): Measure | null => {
  if (part.count === undefined) return null;
  // no rows: the table (caption, header, "no rows" line) is one block
  if (part.count === 0) return { height: part.total ?? (part.caption ?? 0) + (part.header ?? guess) + guess };
  const rows = Array.from({ length: part.count }, (_, i) => part.rows?.[i] ?? guess);
  const header = part.header ?? guess;
  const caption = part.caption ?? 0;
  return { height: caption + header + rows.reduce((a, b) => a + b, 0), caption, header, rows };
};
