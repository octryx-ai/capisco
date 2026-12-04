/**
 * Continuous page ("sections" mode of section tabs): which section is the
 * current one, where to scroll for a tab, and which deep link names a section.
 * Pure functions; the hook in useSectionScroll.ts feeds them measured values.
 */

export interface SectionBox {
  id: string;
  /** Top edge relative to the viewport (getBoundingClientRect().top). */
  top: number;
  /** Bottom edge relative to the viewport. */
  bottom: number;
}

/**
 * The scroll-spy's current section: the last one whose top has reached `line` (viewport px below the stuck regions), else the first.
 * At the very end of the scroll range the last visible section wins, so a short last section still lights up its tab.
 */
export function resolveActiveSection(sections: SectionBox[], line: number, atEnd: boolean, viewportBottom = Infinity): string {
  if (sections.length === 0) return '';
  const tolerance = 2;
  if (atEnd) {
    const visible = sections.filter(section => section.top < viewportBottom - tolerance && section.bottom > line);
    if (visible.length) return visible[visible.length - 1].id;
  }
  let current = sections[0].id;
  for (const section of sections) {
    if (section.top <= line + tolerance) current = section.id;
    else break;
  }
  return current;
}

/**
 * Scroll position (scrollTop of the scroller) that puts the section's top edge
 * just below the stuck regions. Never negative, never past the end.
 */
export function sectionScrollTop(sectionTop: number, scrollerTop: number, scrollTop: number, inset: number, maxScroll = Infinity): number {
  const target = sectionTop - scrollerTop + scrollTop - inset;
  return Math.max(0, Math.min(maxScroll, Math.round(target)));
}

/** The section a "#id" deep link names, if it is one of these. */
export function sectionFromHash(hash: string, ids: string[]): string | null {
  if (!hash || hash.length < 2) return null;
  let wanted = hash.slice(1);
  try {
    wanted = decodeURIComponent(wanted);
  } catch {
    /* keep the raw text */
  }
  return ids.includes(wanted) ? wanted : null;
}

/**
 * Sections to mount for a jump to `target`: the target and everything above
 * it. A section above that mounts after the jump would grow and push the
 * target down; mounting them first lets the jump land on its final position.
 */
export function sectionsToMount(order: string[], target: string, mounted: ReadonlySet<string>): Set<string> {
  const index = order.indexOf(target);
  const next = new Set(mounted);
  if (index < 0) return next;
  order.slice(0, index + 1).forEach(id => next.add(id));
  return next;
}

/**
 * The element that scrolls the page for this node: the nearest ancestor with
 * scrollable overflow that actually has something to scroll; failing that the
 * nearest one with scrollable overflow; failing that the document.
 */
export function scrollParentOf(node: HTMLElement | null): HTMLElement | null {
  if (typeof window === 'undefined' || !node) return null;
  let candidate: HTMLElement | null = null;
  for (let el = node.parentElement; el; el = el.parentElement) {
    const style = window.getComputedStyle(el);
    if (/(auto|scroll|overlay)/.test(style.overflowY)) {
      if (el.scrollHeight > el.clientHeight + 1) return el;
      candidate ??= el;
    }
  }
  const root = document.scrollingElement as HTMLElement | null;
  if (root && root.scrollHeight > root.clientHeight + 1) return root;
  return candidate ?? root;
}

/** Default and bounds of areaMinHeight (px). */
export const AREA_MIN_HEIGHT = 320;
/** Content below the area that is kept in view at most (sticky action bar, page padding, footer). */
export const AREA_MAX_BELOW = 240;

/**
 * Height of an "area" sectionScroll: the scroller's visible height below the area's top (`offsetTop`, from the content top) minus the content after it
 * (`below`), so only the area scrolls.
 * Never below `min`: on a short window the page scrolls a little instead of squeezing the area to nothing.
 */
export function areaHeight(m: { viewportHeight: number; offsetTop: number; below: number; min?: number; maxBelow?: number }): number {
  const min = Number.isFinite(m.min) && (m.min as number) > 0 ? Math.max(120, Math.min(2000, m.min as number)) : AREA_MIN_HEIGHT;
  const below = Math.max(0, Math.min(m.maxBelow ?? AREA_MAX_BELOW, Number.isFinite(m.below) ? m.below : 0));
  const available = m.viewportHeight - Math.max(0, m.offsetTop) - below;
  return Math.max(min, Math.floor(Number.isFinite(available) ? available : 0));
}
