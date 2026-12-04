import { useCallback, useEffect, useState } from 'react';
import type { Container } from '../types';
import { newTileId } from '../components/tiles/placement';

/**
 * A new section of a page: the free grid, tiles rising into free space (no gaps). This is what "Add section", the
 * first tile of an empty page and "copy to another page" create; templates may start from it too.
 */
export const newGridSection = (fields: Partial<Container> = {}): Container => ({
  id: newTileId('container'), type: 'container', layout: '', layoutType: 'absolute-grid',
  freeGrid: {}, autoCompact: 'vertical', components: [], ...fields
});

/** The DOM event that asks a section's title field to take the focus (after "Add section"). */
export const FOCUS_SECTION_TITLE = 'appbuilder-focus-section-title';
export const focusSectionTitle = (containerId: string) =>
  requestAnimationFrame(() => document.dispatchEvent(new CustomEvent(FOCUS_SECTION_TITLE, { detail: { containerId } })));

/**
 * Folded or open is each viewer's choice, kept per page and section in this browser; without a choice sectionCollapsed
 * applies. Without storage the choice lasts until the page is left.
 */
const storageKey = (pageId: number | string | null, containerId: string) => `apb.section.${pageId ?? 'page'}.${containerId}`;

export const readCollapsed = (pageId: number | string | null, containerId: string): boolean | null => {
  try {
    const value = window.localStorage.getItem(storageKey(pageId, containerId));
    return value === '1' ? true : value === '0' ? false : null;
  } catch {
    return null;
  }
};

export const writeCollapsed = (pageId: number | string | null, containerId: string, collapsed: boolean) => {
  try {
    window.localStorage.setItem(storageKey(pageId, containerId), collapsed ? '1' : '0');
  } catch {
    // no storage: the choice holds for this visit only
  }
};

export const useSectionCollapsed = (pageId: number | null, container: Pick<Container, 'id' | 'sectionCollapsed' | 'sectionTitle'>) => {
  const titled = !!String(container.sectionTitle || '').trim();
  const initial = () => (titled ? readCollapsed(pageId, container.id) ?? !!container.sectionCollapsed : false);
  const [collapsed, setCollapsed] = useState<boolean>(initial);
  // another page or section in the same component (navigation keeps components): read its own state
  useEffect(() => { setCollapsed(initial()); }, [pageId, container.id, titled]);
  const toggle = useCallback(() => {
    setCollapsed(previous => {
      writeCollapsed(pageId, container.id, !previous);
      return !previous;
    });
  }, [pageId, container.id]);
  return { collapsed: titled && collapsed, toggle, titled };
};
