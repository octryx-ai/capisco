import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resolveActiveSection, scrollParentOf, sectionFromHash, sectionScrollTop, sectionsToMount, SectionBox } from './sectionScroll';

/**
 * Continuous page ("sections" mode): scroll-spy, smooth tab scrolling, "#<section id>" deep links (followed until settled, up to DEEP_LINK_SETTLE_MS)
 * and lazy mounting near the viewport.
 * It listens to document scroll events (capture) so it works wherever the page scrolls; an 'area' container passes its own `scroller` instead.
 */

const NEAR_VIEWPORT = '600px 0px 600px 0px';
const SETTLE_MS = 1400;
/** Arrival on "#section": data of the sections above may take seconds (live queries). */
export const DEEP_LINK_SETTLE_MS = 12000;
const SETTLE_STEP_MS = 120;

const isRoot = (el: Element | null) =>
  !!el && typeof document !== 'undefined' && (el === document.scrollingElement || el === document.documentElement || el === document.body);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface SectionScroll {
  active: string;
  mounted: ReadonlySet<string>;
  sectionRef: (id: string) => (el: HTMLElement | null) => void;
  scrollToSection: (id: string, options?: { smooth?: boolean; writeHash?: boolean; settleMs?: number }) => void;
}

export function useSectionScroll(options: {
  enabled: boolean;
  ids: string[];
  root: HTMLElement | null;
  /** Height covered by stuck regions for this container (read when needed). */
  inset: () => number;
  lazy: boolean;
  /** Deep links and hash updates (viewer only). */
  hashLinks: boolean;
  /** The element the sections scroll in (sectionScroll 'area'); default: the page's scroll container. */
  scroller?: HTMLElement | null;
}): SectionScroll {
  const { enabled, ids, root, inset, lazy, hashLinks, scroller: ownScroller = null } = options;
  const scrollerOf = useCallback((el: HTMLElement | null) => ownScroller || scrollParentOf(el), [ownScroller]);
  const key = ids.join('|');
  const order = useMemo(() => ids, [key]);
  const elements = useRef(new Map<string, HTMLElement>());
  const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const [active, setActive] = useState(order[0] || '');
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set(lazy ? order.slice(0, 1) : order));
  /** Set by a click until the user scrolls by hand: the clicked tab stays current. */
  const locked = useRef<string | null>(null);
  const settleTimer = useRef<number | null>(null);

  useEffect(() => {
    setMounted(previous => {
      if (!lazy) return new Set(order);
      const next = new Set([...previous].filter(id => order.includes(id)));
      if (order[0]) next.add(order[0]);
      return next;
    });
    setActive(current => (order.includes(current) ? current : order[0] || ''));
  }, [order, lazy]);

  const sectionRef = useCallback((id: string) => {
    let ref = refs.current.get(id);
    if (!ref) {
      ref = (el: HTMLElement | null) => {
        if (el) elements.current.set(id, el);
        else elements.current.delete(id);
      };
      refs.current.set(id, ref);
    }
    return ref;
  }, []);

  const measure = useCallback(() => {
    if (!enabled || !root) return;
    const scroller = scrollerOf(root);
    if (!scroller) return;
    const scrollerRect = isRoot(scroller) ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const boxes: SectionBox[] = order
      .map(id => {
        const rect = elements.current.get(id)?.getBoundingClientRect();
        return rect ? { id, top: rect.top, bottom: rect.bottom } : null;
      })
      .filter((box): box is SectionBox => box !== null);
    const atEnd = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
    const id = resolveActiveSection(boxes, scrollerRect.top + inset(), atEnd, scrollerRect.bottom);
    if (locked.current) return;
    if (id) setActive(current => (current === id ? current : id));
  }, [enabled, root, order, inset, scrollerOf]);

  // Scroll-spy: one listener for the whole document, throttled to one frame.
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    // A hand on the wheel, a finger or a key ends the lock of a tab click.
    // (pointerdown: dragging the scrollbar.)
    const release = () => {
      locked.current = null;
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('wheel', release, { capture: true, passive: true });
    window.addEventListener('touchstart', release, { capture: true, passive: true });
    window.addEventListener('pointerdown', release, { capture: true, passive: true });
    window.addEventListener('keydown', release, { capture: true });
    onScroll();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('scroll', onScroll, { capture: true } as any);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', release, { capture: true } as any);
      window.removeEventListener('touchstart', release, { capture: true } as any);
      window.removeEventListener('pointerdown', release, { capture: true } as any);
      window.removeEventListener('keydown', release, { capture: true } as any);
    };
  }, [enabled, measure]);

  // Lazy mounting: a section joins once it is within NEAR_VIEWPORT of the visible area.
  useEffect(() => {
    if (!enabled || !lazy || !root || typeof IntersectionObserver === 'undefined') {
      if (enabled && lazy && typeof IntersectionObserver === 'undefined') setMounted(new Set(order));
      return;
    }
    const scroller = scrollerOf(root);
    const observer = new IntersectionObserver(
      entries => {
        const near = entries
          .filter(entry => entry.isIntersecting)
          .map(entry => (entry.target as HTMLElement).dataset.section || '')
          .filter(Boolean);
        if (near.length) setMounted(previous => (near.every(id => previous.has(id)) ? previous : new Set([...previous, ...near])));
      },
      { root: scroller && !isRoot(scroller) ? scroller : null, rootMargin: NEAR_VIEWPORT }
    );
    order.forEach(id => {
      const el = elements.current.get(id);
      if (el && !mounted.has(id)) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [enabled, lazy, root, order, mounted, scrollerOf]);

  const jump = useCallback(
    (id: string, smooth: boolean, settleMs = SETTLE_MS) => {
      const el = elements.current.get(id);
      if (!el || !scrollerOf(el)) return;
      // The scroller is looked up on every step: on arrival the page may not scroll yet (nothing loaded),
      // and the element that will scroll is only known once the content is there.
      const top = (scroller: HTMLElement) => {
        const rootScroller = isRoot(scroller);
        const scrollerTop = rootScroller ? 0 : scroller.getBoundingClientRect().top;
        return sectionScrollTop(el.getBoundingClientRect().top, scrollerTop, scroller.scrollTop, inset(), scroller.scrollHeight - scroller.clientHeight);
      };
      let scroller = scrollerOf(el)!;
      let target = top(scroller);
      scroller.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
      // Content above may still grow (a query arrives, an image loads): follow the
      // section for a moment, until the user takes over. Corrections jump without animation.
      if (settleTimer.current) window.clearInterval(settleTimer.current);
      const started = Date.now();
      let corrected = false;
      settleTimer.current = window.setInterval(() => {
        if (locked.current !== id || Date.now() - started > settleMs || !el.isConnected) {
          if (settleTimer.current) window.clearInterval(settleTimer.current);
          settleTimer.current = null;
          return;
        }
        const now = scrollerOf(el);
        if (!now) return;
        const next = top(now);
        if (now !== scroller || Math.abs(next - target) > 4 || Math.abs(now.scrollTop - next) > 4) {
          // Still smooth-scrolling towards the first target: let the animation finish.
          if (smooth && !corrected && now === scroller && Math.abs(next - target) <= 4) return;
          scroller = now;
          target = next;
          corrected = true;
          now.scrollTo({ top: target, behavior: 'auto' });
        }
      }, SETTLE_STEP_MS);
    },
    [inset, scrollerOf]
  );

  useEffect(
    () => () => {
      if (settleTimer.current) window.clearInterval(settleTimer.current);
    },
    []
  );

  const pendingJump = useRef<{ id: string; smooth: boolean; settleMs: number } | null>(null);
  const [jumpTick, setJumpTick] = useState(0);
  const scrollToSection = useCallback(
    (id: string, opts: { smooth?: boolean; writeHash?: boolean; settleMs?: number } = {}) => {
      if (!order.includes(id)) return;
      locked.current = id;
      setActive(id);
      setMounted(previous => {
        const next = sectionsToMount(order, id, previous);
        return next.size === previous.size ? previous : next;
      });
      if (hashLinks && opts.writeHash !== false && typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          url.hash = id;
          window.history.replaceState(window.history.state, '', url);
        } catch {
          /* the jump still happens */
        }
      }
      pendingJump.current = { id, smooth: opts.smooth !== false && !prefersReducedMotion(), settleMs: opts.settleMs ?? SETTLE_MS };
      setJumpTick(tick => tick + 1);
    },
    [order, hashLinks]
  );

  // The jump runs after the sections above the target have mounted.
  useLayoutEffect(() => {
    const pending = pendingJump.current;
    if (!pending) return;
    pendingJump.current = null;
    const frame = requestAnimationFrame(() => jump(pending.id, pending.smooth, pending.settleMs));
    return () => cancelAnimationFrame(frame);
  }, [jumpTick, jump]);

  // Deep link: "#<section id>" on arrival and on later hash changes.
  useEffect(() => {
    if (!enabled || !hashLinks || typeof window === 'undefined') return;
    const follow = (smooth: boolean, settleMs?: number) => {
      const id = sectionFromHash(window.location.hash, order);
      if (id) scrollToSection(id, { smooth, writeHash: false, settleMs });
    };
    // Arrival: no animation, and the target is held until the page has settled.
    follow(false, DEEP_LINK_SETTLE_MS);
    const onHash = () => follow(true);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [enabled, hashLinks, order, scrollToSection]);

  return { active, mounted, sectionRef, scrollToSection };
}
