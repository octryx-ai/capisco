import { useEffect, useMemo, useState } from 'react';
import { responsiveColumnCount } from './columnStacks';

/** The column count that fits the observed width of the root: the target count, or one column when it gets too tight. */
export function useResponsiveColumnCount(rootEl: HTMLElement | null, targetColumns: number, minWidth: number): number {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!rootEl || typeof ResizeObserver === 'undefined') return;
    const resizeObserver = new ResizeObserver(entries => {
      const measuredWidth = entries[0]?.contentRect.width;
      if (measuredWidth) setWidth(measuredWidth);
    });
    resizeObserver.observe(rootEl);
    return () => resizeObserver.disconnect();
  }, [rootEl]);
  return useMemo(() => responsiveColumnCount(width, targetColumns, minWidth), [width, targetColumns, minWidth]);
}
