import {useLayoutEffect, useState, type RefObject} from 'react';

/** Opt-in height within the current scrolling work area, with bounded cleanup. */
export function useViewportGridHeight(ref: RefObject<HTMLDivElement>, enabled: boolean, maximum: number, layoutKey: string) {
  const upper = Number.isFinite(maximum) ? Math.max(120, Math.min(10000, maximum)) : 500;
  const [height, setHeight] = useState(upper);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    let frame: number | undefined;
    const ancestors: HTMLElement[] = [];
    let scrollArea: HTMLElement | null = null;
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      ancestors.push(parent);
    }
    const measure = () => {
      // A natural-height widget wrapper may also have overflow:auto. It is not the viewport; using its
      // bottom would shrink the grid on each resize.
      scrollArea ||= ancestors.find(parent => /auto|scroll/.test(getComputedStyle(parent).overflowY)
        && parent.scrollHeight > parent.clientHeight + 1) || null;
      const bottom = Math.min(window.innerHeight, scrollArea?.getBoundingClientRect().bottom ?? window.innerHeight);
      const next = Math.max(120, Math.min(upper, Math.floor(bottom-element.getBoundingClientRect().top-16)));
      setHeight(previous => previous === next ? previous : next);
    };
    const schedule = () => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {frame=undefined; measure();});
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    ancestors.forEach(parent => observer?.observe(parent));
    window.addEventListener('resize', schedule, {passive:true});
    measure();
    return () => {observer?.disconnect();window.removeEventListener('resize',schedule);if(frame!==undefined)cancelAnimationFrame(frame);};
  }, [ref, enabled, upper, layoutKey]);
  return enabled ? height : maximum;
}
