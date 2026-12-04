import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PAGE_SCOPE, StickyEdge, StickyEntry, stackStickyOffsets, stickyInset } from './stickyOffsets';
import { scrollParentOf } from '../sectionScroll';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useCompactOnScroll } from './compactOnScroll';
import '../sections.css';

/**
 * The page's register of sticky regions (rules in stickyOffsets.ts): it keeps them in document order, measures their heights and hands each its `top`/`bottom`.
 * Without a provider (a widget rendered on its own, a test) a region simply sits at its own offset.
 */

interface Registered {
  element: HTMLElement;
  edge: StickyEdge;
  scope: string;
  offset: number;
  height: number;
  padding: number;
}

interface StickyStackValue {
  register: (id: string, entry: Omit<Registered, 'height' | 'padding'>) => () => void;
  offsets: Record<string, number>;
  inset: (scope: string) => number;
}

const StickyContext = createContext<StickyStackValue | null>(null);

const documentOrder = (a: Registered, b: Registered): number => {
  if (a.element === b.element) return 0;
  const position = a.element.compareDocumentPosition(b.element);
  return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : position & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0;
};

export const StickyStackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const entries = useRef(new Map<string, Registered>());
  const [version, setVersion] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const bump = useCallback(() => setVersion(v => v + 1), []);

  const measure = useCallback(() => {
    let changed = false;
    entries.current.forEach(entry => {
      const height = entry.element.getBoundingClientRect().height;
      if (Math.abs(height - entry.height) > 0.5) {
        entry.height = height;
        changed = true;
      }
    });
    if (changed) bump();
  }, [bump]);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    entries.current.forEach(entry => observer.current!.observe(entry.element));
    return () => {
      observer.current?.disconnect();
      observer.current = null;
    };
  }, [measure]);

  const register = useCallback(
    (id: string, entry: Omit<Registered, 'height' | 'padding'>) => {
      const full: Registered = { ...entry, height: entry.element.getBoundingClientRect().height, padding: scrollPadding(entry.element, entry.edge) };
      entries.current.set(id, full);
      observer.current?.observe(entry.element);
      bump();
      return () => {
        if (entries.current.get(id) === full) {
          entries.current.delete(id);
          observer.current?.unobserve(entry.element);
          bump();
        }
      };
    },
    [bump]
  );

  const ordered = useMemo<StickyEntry[]>(
    () =>
      [...entries.current.entries()]
        .filter(([, entry]) => entry.element.isConnected)
        .sort(([, a], [, b]) => documentOrder(a, b))
        .map(([id, entry]) => ({ id, edge: entry.edge, scope: entry.scope, height: entry.height, offset: entry.offset })),
    [version]
  );
  // A scroll container's padding moves its sticky edge inwards; the stack counts from the visible edge.
  const offsets = useMemo(() => {
    const raw = stackStickyOffsets(ordered);
    return Object.fromEntries(Object.entries(raw).map(([id, value]) => [id, value - (entries.current.get(id)?.padding ?? 0)]));
  }, [ordered]);
  const inset = useCallback((scope: string) => stickyInset(ordered, scope), [ordered]);
  const value = useMemo(() => ({ register, offsets, inset }), [register, offsets, inset]);
  return <StickyContext.Provider value={value}>{children}</StickyContext.Provider>;
};

/**
 * Registers an element as a sticky region while `enabled`; returns the offset
 * in px it should use as `top` (or `bottom`).
 */
export function useStickyEntry(
  id: string,
  element: HTMLElement | null,
  options: { enabled: boolean; edge?: StickyEdge; scope?: string; offset?: number }
): number {
  const stack = useContext(StickyContext);
  const { enabled, edge = 'top', scope = PAGE_SCOPE, offset = 0 } = options;
  useLayoutEffect(() => {
    if (!stack || !enabled || !element) return;
    return stack.register(id, { element, edge, scope, offset });
  }, [stack?.register, id, element, enabled, edge, scope, offset]);
  if (!enabled) return 0;
  return stack?.offsets[id] ?? Math.max(0, offset);
}

/** Height covered by stuck regions at the top for content of `scope` (0 without a provider). */
export function useStickyInset(scope: string): number {
  const stack = useContext(StickyContext);
  return stack ? stack.inset(scope) : 0;
}

/** Reads the current inset lazily (event handlers that run after a re-render). */
export function useStickyInsetReader(scope: string): () => number {
  const inset = useStickyInset(scope);
  const latest = useRef(inset);
  latest.current = inset;
  return useCallback(() => latest.current, []);
}

/** Padding of the element's scroll container on that edge (sticky positions are measured inside it). */
const scrollPadding = (element: HTMLElement, edge: StickyEdge): number => {
  if (typeof window === 'undefined') return 0;
  const scroller = scrollParentOf(element);
  if (!scroller || scroller === document.scrollingElement) return 0;
  const value = parseFloat(window.getComputedStyle(scroller)[edge === 'top' ? 'paddingTop' : 'paddingBottom']);
  return Number.isFinite(value) ? value : 0;
};

/** Clamp of the configurable numbers (px / z-index). */
export const stickyNumber = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(value);
  return Number.isFinite(n) && value !== '' && value !== null && value !== undefined ? Math.min(max, Math.max(min, n)) : fallback;
};

/**
 * A container that stays at the top or bottom of the page while it scrolls (container.sticky); the wrapper is the
 * sticky element and the page background hides what scrolls under it. With collapseOnScroll (top only) the wrapper gets
 * data-compact="true" past the threshold, so CSS swaps hideWhenCompact/showWhenCompact widgets and a toggle opens it
 * again.
 */
export const StickyRegion: React.FC<{
  id: string;
  edge: StickyEdge;
  offset?: number;
  zIndex?: number;
  collapse?: { threshold: number } | null;
  children: React.ReactNode;
}> = ({ id, edge, offset = 0, zIndex = 30, collapse = null, children }) => {
  const { t } = useTranslation();
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const position = useStickyEntry(`container:${id}`, element, { enabled: true, edge, scope: PAGE_SCOPE, offset });
  const collapsing = !!collapse && edge === 'top';
  const { compact, pinnedOpen, toggle } = useCompactOnScroll(element, { enabled: collapsing, threshold: collapse?.threshold ?? 120 });
  const label = compact
    ? t('editor.compactExpand', { defaultValue: 'Show the whole header' })
    : t('editor.compactCollapse', { defaultValue: 'Make the header compact' });
  return (
    <div
      ref={setElement}
      className={`apb-sticky-region${collapsing ? ' apb-compactable' : ''}`}
      data-sticky={edge}
      data-sticky-container={id}
      data-compact={compact ? 'true' : undefined}
      style={{ position: 'sticky', [edge]: position, zIndex, background: 'var(--apb-sticky-bg, transparent)' }}
    >
      {children}
      {collapsing && (compact || pinnedOpen) && (
        <button type="button" className="apb-compact-toggle" aria-expanded={!compact} aria-label={label} title={label} onClick={toggle}>
          {compact ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
        </button>
      )}
    </div>
  );
};
