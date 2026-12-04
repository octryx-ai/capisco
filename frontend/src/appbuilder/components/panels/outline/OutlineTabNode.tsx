import React from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { ContainerComponent } from '../../../types';
import { focusAdjacentTreeRow } from './outlineTreeFocus';
import type { OutlineDragDrop } from './useOutlineDragDrop';

interface OutlineTabNodeProps {
  containerId: string;
  tabId: string;
  tabKey: string;
  tabLabel: string;
  tabComps: ContainerComponent[];
  isActiveTab: boolean;
  tabExpanded: boolean;
  drag: OutlineDragDrop;
  setTabCollapsed: (tabKey: string, collapsed: boolean) => void;
  activateSectionTab: (containerId: string, tabId: string) => void;
  renderWidgetItem: (comp: ContainerComponent, idx: number, listLen: number) => React.ReactNode;
}

/** A section tab in the outline: a drop target for widgets that expands to list the tab's widgets. */
export const OutlineTabNode: React.FC<OutlineTabNodeProps> = ({
  containerId,
  tabId,
  tabKey,
  tabLabel,
  tabComps,
  isActiveTab,
  tabExpanded,
  drag,
  setTabCollapsed,
  activateSectionTab,
  renderWidgetItem
}) => (
  <li className="ab-tree-tab-node" role="treeitem" aria-expanded={tabExpanded} aria-selected={isActiveTab}>
    <div
      className="ab-tree-row ab-tree-tab-row"
      tabIndex={0}
      data-active-tab={isActiveTab || undefined}
      data-drop-target={drag.dropTargetKey === `tab:${tabKey}` || undefined}
      onDragOver={(e) => {
        if (!drag.dragItem || drag.dragItem.kind !== 'widget') return;
        e.preventDefault();
        e.stopPropagation();
        drag.setDropTargetKey(`tab:${tabKey}`);
      }}
      onDragLeave={() => drag.clearDropTarget(`tab:${tabKey}`)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        drag.handleDropOnTab(containerId, tabId);
      }}
      onClick={(e) => {
        e.stopPropagation();
        activateSectionTab(containerId, tabId);
        setTabCollapsed(tabKey, false);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          focusAdjacentTreeRow(e.currentTarget, 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          focusAdjacentTreeRow(e.currentTarget, -1);
        } else if (e.key === 'ArrowRight' && !tabExpanded) {
          e.preventDefault();
          setTabCollapsed(tabKey, false);
        } else if (e.key === 'ArrowLeft' && tabExpanded) {
          e.preventDefault();
          setTabCollapsed(tabKey, true);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activateSectionTab(containerId, tabId);
          setTabCollapsed(tabKey, false);
        }
      }}
    >
      <button
        type="button"
        className="ab-tree-toggle"
        onClick={(e) => {
          e.stopPropagation();
          setTabCollapsed(tabKey, tabExpanded);
        }}
        aria-label={tabExpanded ? 'Collapse tab' : 'Expand tab'}
      >
        {tabComps.length > 0
          ? (tabExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />)
          : null}
      </button>
      <span className="ab-tree-tab-icon" aria-hidden="true">
        <Layers size={12} />
      </span>
      <span className="ab-tree-label" title={tabLabel}>{tabLabel}</span>
      <span className="ab-tree-pill">{tabComps.length}</span>
    </div>
    {tabExpanded && tabComps.length > 0 && (
      <ul className="ab-tree-children ab-tree-tab-children" role="group">
        {tabComps.map((comp, idx) => renderWidgetItem(comp, idx, tabComps.length))}
      </ul>
    )}
  </li>
);
