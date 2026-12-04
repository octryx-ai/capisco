import { useEffect, useState } from 'react';
import { Container } from '../../types';
import { scrollParentOf } from './sectionScroll';

/** A sticky context column must fit the visible height of the scrolling area; this measures that area and its top padding. */
export function useStickyContextHeight(container: Container, rootEl: HTMLElement | null, areaMode: boolean, areaEl: HTMLElement | null) {
  const [scrollerHeight, setScrollerHeight] = useState<number | null>(null);
  const [scrollerPadTop, setScrollerPadTop] = useState(0);
  useEffect(() => {
    if (!container.stickyContext || container.columnFlow !== 'regions') return;
    const scroller = areaMode ? areaEl : scrollParentOf(rootEl);
    if (!scroller) return;
    const update = () => {
      setScrollerHeight(scroller === document.scrollingElement ? window.innerHeight : scroller.clientHeight);
      setScrollerPadTop(scroller === document.scrollingElement ? 0 : parseFloat(getComputedStyle(scroller).paddingTop) || 0);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [container.stickyContext, container.columnFlow, rootEl, areaMode, areaEl]);
  return { scrollerHeight, scrollerPadTop };
}
