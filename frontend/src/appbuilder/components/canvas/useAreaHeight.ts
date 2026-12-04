import { useEffect, useState } from 'react';
import { areaHeight, scrollParentOf } from './sectionScroll';

/**
 * The height of a scrolling area (sectionScroll 'area'): the visible page below the area's top edge (see areaHeight()),
 * measured against the page's scroll container. It follows size changes of the window, the scroller and the content
 * above, and is null while there is nothing to measure.
 */
export function useAreaHeight(area: HTMLElement | null, minHeight?: number): number | null {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!area || typeof window === 'undefined') { setHeight(null); return; }
    const min = Number(minHeight);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const scroller = scrollParentOf(area);
      const root = !scroller || scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body;
      const viewportHeight = root ? window.innerHeight : scroller!.clientHeight;
      const scrollerTop = root ? 0 : scroller!.getBoundingClientRect().top + (scroller!.clientTop || 0);
      const scrollTop = root ? (document.scrollingElement?.scrollTop ?? window.scrollY ?? 0) : scroller!.scrollTop;
      const rect = area.getBoundingClientRect();
      const offsetTop = rect.top - scrollerTop + scrollTop;
      // What follows the area: down to the bottom of the scroller's content (not of the scroller - empty space
      // below a short page must not count), plus the scroller's bottom padding.
      const host = root ? document.body : scroller!;
      const contentBottom = Array.from(host.children).reduce((max, child) => Math.max(max, (child as HTMLElement).getBoundingClientRect().bottom), rect.bottom);
      const padBottom = root ? 0 : parseFloat(getComputedStyle(scroller!).paddingBottom) || 0;
      const below = contentBottom - rect.bottom + padBottom;
      const next = areaHeight({ viewportHeight, offsetTop, below, min: Number.isFinite(min) && min > 0 ? min : undefined });
      setHeight(current => (current !== null && Math.abs(current - next) < 1 ? current : next));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('resize', schedule);
    const scroller = scrollParentOf(area);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    if (observer) {
      // The scroller (window size, drawer width) and its content (anything above or below the area growing)
      const watched = scroller && scroller !== document.scrollingElement ? scroller : document.body;
      observer.observe(watched);
      Array.from(watched.children).forEach(child => observer.observe(child));
    }
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
    };
  }, [area, minHeight]);
  return height;
}
