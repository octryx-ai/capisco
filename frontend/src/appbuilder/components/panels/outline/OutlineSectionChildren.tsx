import React from 'react';
import { useTranslation } from 'react-i18next';
import { Container, ContainerComponent } from '../../../types';
import { leadingComponents, parseSectionTabs } from '../../canvas/sectionTabs';
import { resolveI18n } from '../../../utils/textResolve';
import { OutlineTabNode } from './OutlineTabNode';
import type { OutlineDragDrop } from './useOutlineDragDrop';

interface OutlineSectionChildrenProps {
  container: Container;
  components: ContainerComponent[];
  needle: string;
  activeTabId?: string;
  collapsedTabs: Record<string, boolean>;
  setTabCollapsed: (tabKey: string, collapsed: boolean) => void;
  drag: OutlineDragDrop;
  activateSectionTab: (containerId: string, tabId: string) => void;
  renderWidgetItem: (comp: ContainerComponent, idx: number, listLen: number) => React.ReactNode;
}

/**
 * Children of an expanded section: its widgets, or for tabbed sections the leading widgets plus one node per tab.
 * While filtering, tabs without matches are hidden and the rest are expanded.
 */
export const OutlineSectionChildren: React.FC<OutlineSectionChildrenProps> = ({
  container,
  components,
  needle,
  activeTabId: storedActiveTabId,
  collapsedTabs,
  setTabCollapsed,
  drag,
  activateSectionTab,
  renderWidgetItem
}) => {
  const { t } = useTranslation();
  const containerTabs = parseSectionTabs(container.sectionTabs);

  if (containerTabs.length > 0) {
    const activeTabId = storedActiveTabId
      || containerTabs.find((tab) => tab.id === container.defaultSectionTab)?.id
      || containerTabs[0]?.id;
    const lead = leadingComponents(components, containerTabs);
    return (
      <ul className="ab-tree-children" role="group">
        {lead.map((comp, idx) => renderWidgetItem(comp, idx, lead.length))}
        {containerTabs.map((tab) => {
          const tabComps = components.filter((comp) => comp.properties?.sectionTab === tab.id);
          const tabLabel = resolveI18n(tab.label, t) || tab.label || tab.id;
          const tabMatches = Boolean(needle) && tabLabel.toLowerCase().includes(needle);
          if (needle && tabComps.length === 0 && !tabMatches) return null;
          const tabKey = `${container.id}::${tab.id}`;
          const isActiveTab = activeTabId === tab.id;
          const tabExpanded = Boolean(needle)
            || (collapsedTabs[tabKey] !== undefined ? !collapsedTabs[tabKey] : isActiveTab);
          return (
            <OutlineTabNode
              key={tabKey}
              containerId={container.id}
              tabId={tab.id}
              tabKey={tabKey}
              tabLabel={tabLabel}
              tabComps={tabComps}
              isActiveTab={isActiveTab}
              tabExpanded={tabExpanded}
              drag={drag}
              setTabCollapsed={setTabCollapsed}
              activateSectionTab={activateSectionTab}
              renderWidgetItem={renderWidgetItem}
            />
          );
        })}
      </ul>
    );
  }

  if (components.length === 0) return null;
  return (
    <ul className="ab-tree-children" role="group">
      {components.map((comp, compIdx) => renderWidgetItem(comp, compIdx, components.length))}
    </ul>
  );
};
