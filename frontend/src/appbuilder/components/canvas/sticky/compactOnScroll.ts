import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { scrollParentOf } from '../sectionScroll';

/**
 * A sticky header that turns compact while the page scrolls (container.collapseOnScroll), with hysteresis: full again only near the top.
 * It only collapses when the scroll range minus the height it gives back still passes the threshold, else a barely long page would loop open/closed.
 */

export const COLLAPSE_THRESHOLD = 120;

export interface CompactInput {
  /** Scroll position of the scroller that moved (px). */
  top: number;
  threshold: number;
  /** scrollHeight - clientHeight of that scroller. */
  range: number;
  /** Height the header gives back when compact (full minus compact; an estimate before the first collapse). */
  delta: number;
}

export function nextCompact(current: boolean, m: CompactInput): boolean {
  const threshold = Math.max(8, Number.isFinite(m.threshold) ? m.threshold : COLLAPSE_THRESHOLD);
  if (current) return m.top > threshold * 0.25;
  return m.top > threshold && m.range - Math.max(0, m.delta) > threshold;
}

export function collapseThreshold(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && value !== '' && value !== null && value !== undefined ? Math.min(2000, Math.max(8, n)) : COLLAPSE_THRESHOLD;
}

const isRootEl = (el: Element | null) => !!el && (el === document.scrollingElement || el === document.documentElement || el === document.body);

/**
 * State of a collapsing header: listens to its page's scroller and to any
 * scrolling area (sectionScroll 'area', [data-section-area]) on the same page.
 * `toggle` opens a compact header by hand (it stays open until the page is
 * back near the top) or closes an opened one again.
 */
export function useCompactOnScroll(element: HTMLElement | null, options: { enabled: boolean; threshold: number }) {
  const { enabled, threshold } = options;
  const [compact, setCompact] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const state = useRef({ compact: false, pinnedOpen: false, full: 0, small: 0, tops: new Map<EventTarget, number>() });
  state.current.compact = compact;
  state.current.pinnedOpen = pinnedOpen;

  // Measure the header in both states: the full height is known before the first collapse, the compact one after it.
  useLayoutEffect(() => {
    if (!element) return;
    const height = element.getBoundingClientRect().height;
    if (compact) state.current.small = height; else state.current.full = height;
  }, [element, compact]);

  const evaluate = useCallback((source: Element) => {
    const s = state.current;
    const top = source.scrollTop;
    s.tops.set(source, top);
    const highest = Math.max(0, ...s.tops.values());
    const range = source.scrollHeight - source.clientHeight;
    if (s.pinnedOpen) {
      if (highest <= threshold * 0.25) setPinnedOpen(false);
      return;
    }
    const delta = s.small > 0 ? s.full - s.small : s.full * 0.4;
    const next = nextCompact(s.compact, { top: highest, threshold, range, delta });
    if (next !== s.compact) setCompact(next);
  }, [threshold]);

  useEffect(() => {
    if (!enabled || !element || typeof document === 'undefined') { setCompact(false); setPinnedOpen(false); return; }
    const page = scrollParentOf(element);
    const pageRoot = !page || isRootEl(page);
    let frame = 0;
    let pending: Element | null = null;
    const onScroll = (event: Event) => {
      const raw = event.target as any;
      const target: Element | null = raw === document || isRootEl(raw) ? (document.scrollingElement as Element) : raw instanceof Element ? raw : null;
      if (!target) return;
      const isPage = pageRoot ? isRootEl(target) : target === page;
      const isArea = !isPage && target.matches?.('[data-section-area]') && (pageRoot || !!page?.contains(target));
      if (!isPage && !isArea) return;
      pending = target;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (pending) evaluate(pending); });
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('scroll', onScroll, { capture: true } as any);
      state.current.tops.clear();
    };
  }, [enabled, element, evaluate]);

  const toggle = useCallback(() => {
    if (state.current.compact) { setCompact(false); setPinnedOpen(true); }
    else { setPinnedOpen(false); setCompact(true); }
  }, []);

  return { compact: enabled && compact, pinnedOpen: enabled && pinnedOpen, toggle };
}
