import { Container, ContainerComponent } from '../../../types';
import { parseSectionTabs } from '../../canvas/sectionTabs';
import { resolveI18n } from '../../../utils/textResolve';
import { containerLabel, widgetLabel } from './outlineLabels';

export interface OutlineEntry {
  container: Container;
  index: number;
  components: ContainerComponent[];
}

/**
 * Filters the outline by a lower-cased needle: a matching section keeps all widgets, otherwise only matching
 * widgets (by label, type, id or tab label) remain. Sections with a matching tab stay even without widgets.
 */
export const filterOutline = (containers: Container[], needle: string, t: any): OutlineEntry[] => {
  if (!needle) return containers.map((c, index) => ({ container: c, index, components: c.components }));
  return containers
    .map((container, index) => {
      const cTitle = (containerLabel(container, t) || container.id || '').toLowerCase();
      const tabs = parseSectionTabs(container.sectionTabs);
      const matchingTabIds = new Set(
        tabs.filter((tab) => (resolveI18n(tab.label, t) || tab.label || tab.id).toLowerCase().includes(needle)).map((tab) => tab.id)
      );
      const containerMatches = cTitle.includes(needle) || (container.layoutType || '').toLowerCase().includes(needle);
      const matchingComps = container.components.filter((comp) => {
        const label = widgetLabel(comp, t).toLowerCase();
        return label.includes(needle)
          || comp.type.toLowerCase().includes(needle)
          || comp.id.toLowerCase().includes(needle)
          || (typeof comp.properties?.sectionTab === 'string' && matchingTabIds.has(comp.properties.sectionTab));
      });
      if (containerMatches) return { container, index, components: container.components };
      if (matchingComps.length > 0 || matchingTabIds.size > 0) return { container, index, components: matchingComps };
      return null;
    })
    .filter((entry): entry is OutlineEntry => entry !== null);
};
