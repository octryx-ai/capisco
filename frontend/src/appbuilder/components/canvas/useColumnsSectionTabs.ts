import { useCallback, useEffect, useMemo, useState } from 'react';
import { Container } from '../../types';
import { getCurrentUserRoles } from '../../utils/textResolve';
import { parseSectionTabs, roleHiddenTabs } from './sectionTabs';
import { sectionFromHash } from './sectionScroll';
import { useSectionScroll } from './useSectionScroll';
import { useAreaHeight } from './useAreaHeight';
import { useStickyEntry, useStickyInset, useStickyInsetReader } from './sticky/StickyStack';

/**
 * Section tabs of a columns container: which tabs exist for the user, which one is active, and how the tab bar and the scroll area behave.
 * "tabs" shows one tab at a time; "sections" puts every tab on one scrolling page with a scroll-spy tab bar.
 */
export function useColumnsSectionTabs(container: Container, editMode: boolean, rootEl: HTMLDivElement | null) {
  const allTabs = useMemo(() => parseSectionTabs(container.sectionTabs), [container.sectionTabs]);
  // A tab for some roles only is not there at all for everybody else, widgets included. The editor shows every tab.
  const roleHidden = useMemo(() => (editMode ? new Set<string>() : roleHiddenTabs(allTabs, getCurrentUserRoles())), [allTabs, editMode]);
  const tabs = useMemo(() => (roleHidden.size ? allTabs.filter(tab => !roleHidden.has(tab.id)) : allTabs), [allTabs, roleHidden]);
  const shownComponents = useMemo(() => (roleHidden.size
    ? container.components.filter(component => !roleHidden.has(String(component.properties?.sectionTab || ''))) : container.components),
  [container.components, roleHidden]);
  const sectionsMode = tabs.length > 0 && container.sectionMode === 'sections';
  const [sectionState, setSectionState] = useState({ config: '', id: '' });
  const sectionKey = container.id + ':' + (container.sectionTabs || '') + ':' + (container.defaultSectionTab || '');
  const defaultSection = tabs.find(tab => tab.id === container.defaultSectionTab)?.id || tabs[0]?.id || '';
  const tabsActive = sectionState.config === sectionKey && tabs.some(tab => tab.id === sectionState.id) ? sectionState.id : defaultSection;
  const selectTab = (id: string) => setSectionState({ config: sectionKey, id });

  // sectionScroll 'area': only the area below the tab bar scrolls, as high as the rest of the window. Viewer and preview only.
  const areaMode = tabs.length > 0 && container.sectionScroll === 'area' && !editMode;
  const [areaEl, setAreaEl] = useState<HTMLDivElement | null>(null);
  const areaPx = useAreaHeight(areaMode ? areaEl : null, container.areaMinHeight);
  // Sticky tab bar (default: on in "sections", off in "tabs"). In an area the bar sits above the scrolling part, so it needs no sticky register.
  const tabsSticky = tabs.length > 0 && !areaMode && (container.sectionTabsSticky ?? sectionsMode);
  const [tabBar, setTabBar] = useState<HTMLElement | null>(null);
  const tabBarTop = useStickyEntry(`tabs:${container.id}`, tabBar, { enabled: tabsSticky, scope: container.id });
  const pageInsetOf = useStickyInsetReader(container.id);
  const insetOf = useCallback(() => (areaMode ? 0 : pageInsetOf()), [areaMode, pageInsetOf]);
  const pageContextTop = useStickyInset(container.id);
  const contextTop = areaMode ? 0 : pageContextTop;
  const sectionIds = useMemo(() => tabs.map(tab => tab.id), [tabs]);
  const sectionScroll = useSectionScroll({
    enabled: sectionsMode, ids: sectionIds, root: rootEl, inset: insetOf,
    lazy: sectionsMode && !editMode && container.sectionLazy !== false, hashLinks: !editMode,
    scroller: areaMode ? areaEl : null
  });
  const activeSection = sectionsMode ? sectionScroll.active : tabsActive;
  // Deep link "#<tab id>" also selects a tab in plain tab mode.
  useEffect(() => {
    if (sectionsMode || editMode || tabs.length === 0 || typeof window === 'undefined') return;
    const follow = () => {
      const id = sectionFromHash(window.location.hash, sectionIds);
      if (id) setSectionState({ config: sectionKey, id });
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [sectionsMode, editMode, sectionIds, sectionKey, tabs.length]);
  // Studio Outline ↔ Canvas tab synchronization in edit mode.
  useEffect(() => {
    if (!editMode || tabs.length === 0 || typeof window === 'undefined') return;
    const onSelectTab = (event: Event) => {
      const detail = (event as CustomEvent<{ containerId?: string; tabId?: string }>).detail;
      if (detail?.containerId !== container.id || !detail.tabId || !tabs.some(tab => tab.id === detail.tabId)) return;
      if (sectionsMode) sectionScroll.scrollToSection(detail.tabId);
      else setSectionState({ config: sectionKey, id: detail.tabId });
    };
    window.addEventListener('apb-select-section-tab', onSelectTab);
    return () => window.removeEventListener('apb-select-section-tab', onSelectTab);
  }, [editMode, tabs, container.id, sectionsMode, sectionScroll, sectionKey]);
  useEffect(() => {
    if (!editMode || !activeSection || tabs.length === 0 || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('apb-active-section-tab', { detail: { containerId: container.id, tabId: activeSection } }));
  }, [editMode, activeSection, tabs.length, container.id]);
  // A long tab bar scrolls sideways so that the current tab stays visible while the page scrolls.
  useEffect(() => {
    if (!sectionsMode || !tabBar) return;
    const index = tabs.findIndex(tab => tab.id === activeSection);
    const link = index >= 0 ? document.getElementById(`${container.id}-tab-${index}`) : null;
    if (!link || tabBar.scrollWidth <= tabBar.clientWidth) return;
    const left = link.getBoundingClientRect().left - tabBar.getBoundingClientRect().left + tabBar.scrollLeft;
    if (left < tabBar.scrollLeft || left + link.offsetWidth > tabBar.scrollLeft + tabBar.clientWidth) {
      tabBar.scrollTo?.({ left: Math.max(0, left - 24), behavior: 'smooth' });
    }
  }, [sectionsMode, tabBar, activeSection, tabs, container.id]);

  return {
    tabs, shownComponents, sectionsMode, tabsActive, selectTab, activeSection, sectionScroll,
    areaMode, areaEl, setAreaEl, areaPx, tabsSticky, setTabBar, tabBarTop, contextTop
  };
}
