/**
 * Dynamic menu tabs: opened detail pages appear as closable sidebar entries, kept per session (sessionStorage).
 * The viewer registers each visited /appbuilder/{id}/view page; the sidebar hides ones that are already static menu items.
 */

export interface DynamicTab {
  /** Path including query = identity (same page with same parameters = one tab) */
  id: string;
  /** The application in whose context the page was opened */
  appId: string | null;
  /** Underlying App Builder page id so friendly-URL tabs match static /appbuilder/{id}/view menu items */
  pageId?: number;
  title: string;
  icon?: string;
  path: string;
  openedAt: number;
}

const STORAGE_KEY = 'dynamicMenuTabs';
const MAX_TABS = 10;
export const DYNAMIC_TABS_EVENT = 'dynamic-tabs-changed';

export const getDynamicTabs = (): DynamicTab[] => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const save = (tabs: DynamicTab[]): void => {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
  window.dispatchEvent(new CustomEvent(DYNAMIC_TABS_EVENT));
};

export const registerDynamicTab = (tab: { title: string; path: string; icon?: string; pageId?: number }): void => {
  if (!tab.path) return;
  const appId = sessionStorage.getItem('currentAppId');
  const existing = getDynamicTabs().filter(t => t.id !== tab.path);
  const next: DynamicTab[] = [
    ...existing,
    {
      id: tab.path,
      appId,
      ...(tab.pageId != null ? { pageId: tab.pageId } : {}),
      title: tab.title,
      path: tab.path,
      ...(tab.icon ? { icon: tab.icon } : {}),
      openedAt: Date.now()
    }
  ];
  // Push out the oldest tabs, so that the list stays usable
  while (next.length > MAX_TABS) next.shift();
  save(next);
};

export const closeDynamicTab = (id: string): void => {
  save(getDynamicTabs().filter(t => t.id !== id));
};
