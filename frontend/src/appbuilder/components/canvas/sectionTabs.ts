import type { ContainerComponent } from '../../types';
import { isVisibleForRoles } from '../../utils/textResolve';
/** visibleRoles: comma list - for other users the tab and its widgets are not there (viewer; the editor shows all). */
export interface SectionTab {
  id: string;
  label: string;
  visibleRoles?: string;
}
export function parseSectionTabs(value: unknown): SectionTab[] {
  try {
    const tabs = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(tabs) || tabs.length > 12) return [];
    const ids = new Set<string>();
    if (
      tabs.some(
        tab =>
          !tab ||
          typeof tab.id !== 'string' ||
          !/^[a-zA-Z0-9_-]{1,64}$/.test(tab.id) ||
          typeof tab.label !== 'string' ||
          tab.label.length > 200 ||
          ids.has(tab.id) ||
          !ids.add(tab.id)
      )
    )
      return [];
    return tabs;
  } catch {
    return [];
  }
}
export function sectionComponents(components: ContainerComponent[], tabs: SectionTab[], active: string) {
  if (!tabs.length) return components;
  return components.filter(
    component =>
      !component.properties?.sectionTab || component.properties.sectionTab === active || !tabs.some(tab => tab.id === component.properties?.sectionTab)
  );
}
/** "sections" mode: widgets that belong to no (existing) tab - shown once, above the sections. */
export function leadingComponents(components: ContainerComponent[], tabs: SectionTab[]) {
  return components.filter(component => !component.properties?.sectionTab || !tabs.some(tab => tab.id === component.properties?.sectionTab));
}
/** Ids of the tabs these roles may not see (visibleRoles of the tab entry). */
export function roleHiddenTabs(tabs: SectionTab[], roles: string[]): Set<string> {
  return new Set(tabs.filter(tab => typeof tab.visibleRoles === 'string' && !isVisibleForRoles(tab.visibleRoles, roles)).map(tab => tab.id));
}
