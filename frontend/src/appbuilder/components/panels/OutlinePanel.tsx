import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X, PanelLeft, Plus } from 'lucide-react';
import { ContainerComponent } from '../../types';
import { useAppBuilderStore } from '../../store';
import { containerLabel } from './outline/outlineLabels';
import { filterOutline } from './outline/outlineFilter';
import { useOutlineSectionTabs } from './outline/useOutlineSectionTabs';
import { useOutlineDragDrop } from './outline/useOutlineDragDrop';
import { useOutlineTreeActions } from './outline/useOutlineTreeActions';
import { OutlineSectionRow } from './outline/OutlineSectionRow';
import { OutlineSectionChildren } from './outline/OutlineSectionChildren';
import { OutlineWidgetItem } from './outline/OutlineWidgetItem';

interface OutlinePanelProps {
  onMinimize: () => void;
  onAddContainer: () => void;
  onOpenFocusEditor?: (containerId: string, component: ContainerComponent) => void;
  onQuickInsertInContainer?: (containerId: string) => void;
}

export const OutlinePanel: React.FC<OutlinePanelProps> = ({
  onMinimize,
  onAddContainer,
  onOpenFocusEditor,
  onQuickInsertInContainer
}) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore((s) => s.containers);
  const selectedContainerId = useAppBuilderStore((s) => s.selectedContainerId);
  const selectedComponents = useAppBuilderStore((s) => s.selectedComponents);

  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [collapsedTabs, setCollapsedTabs] = useState<Record<string, boolean>>({});

  const { activeTabs, activateSectionTab } = useOutlineSectionTabs();
  const drag = useOutlineDragDrop(activateSectionTab);
  const actions = useOutlineTreeActions(activateSectionTab, t);

  const selectedCompIds = useMemo(
    () => new Set(selectedComponents.map((sel) => `${sel.containerId}:${sel.componentId}`)),
    [selectedComponents]
  );

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(() => filterOutline(containers, needle, t), [containers, needle, t]);
  const totalWidgets = containers.reduce((sum, c) => sum + c.components.length, 0);

  const setSectionCollapsed = (containerId: string, value: boolean) =>
    setCollapsed((prev) => ({ ...prev, [containerId]: value }));
  const toggleSectionCollapsed = (containerId: string) =>
    setCollapsed((prev) => ({ ...prev, [containerId]: !prev[containerId] }));
  const setTabCollapsed = (tabKey: string, value: boolean) =>
    setCollapsedTabs((prev) => ({ ...prev, [tabKey]: value }));

  return (
    <div className="ab-panel" data-testid="outline-panel">
      <div className="ab-panel-head">
        <h3>
          {t('editor.outlineTitle', { defaultValue: 'Outline' })}
          <span style={{ marginLeft: 6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 500 }}>
            {containers.length} · {totalWidgets}
          </span>
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
            onClick={onAddContainer}
            title={t('editor.insertContainer', { defaultValue: 'Insert container' })}
            aria-label={t('editor.insertContainer', { defaultValue: 'Insert container' })}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
            onClick={onMinimize}
            aria-label={t('common.close', { defaultValue: 'Close' })}
          >
            <PanelLeft size={14} />
          </button>
        </div>
      </div>

      <div className="ab-palette-search">
        <Search size={14} className="ab-palette-search-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('editor.outlineSearch', { defaultValue: 'Filter layers & widgets…' })}
          aria-label={t('editor.outlineSearch', { defaultValue: 'Filter layers & widgets' })}
        />
        {query && (
          <button
            type="button"
            className="ab-palette-clear"
            onClick={() => setQuery('')}
            aria-label={t('common.clear', { defaultValue: 'Clear' })}
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="ab-panel-body" style={{ padding: '8px' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: '20px 8px', textAlign: 'center', color: 'var(--apb-muted)', fontSize: '12px' }}>
            {containers.length === 0
              ? t('editor.outlineEmpty', { defaultValue: 'No containers yet. Add a container to structure the page.' })
              : t('editor.outlineNoMatch', { defaultValue: 'No matching layers found.' })}
          </div>
        ) : (
          <ul className="ab-tree" role="tree" aria-label={t('editor.outlineTitle', { defaultValue: 'Outline' })}>
            {filtered.map(({ container, index, components }) => {
              const isExpanded = !collapsed[container.id] || Boolean(needle);
              const isContainerSelected = selectedContainerId === container.id && selectedComponents.length === 0;
              const label = containerLabel(container, t) || t('editor.sectionNumber', { defaultValue: 'Section {{n}}', n: index + 1 });
              const renderWidgetItem = (comp: ContainerComponent, compIdx: number, listLen: number) => (
                <OutlineWidgetItem
                  key={comp.id}
                  containerId={container.id}
                  comp={comp}
                  compIdx={compIdx}
                  listLen={listLen}
                  isSelected={selectedCompIds.has(`${container.id}:${comp.id}`)}
                  drag={drag}
                  actions={actions}
                  onOpenFocusEditor={onOpenFocusEditor}
                />
              );

              return (
                <li key={container.id} className="ab-tree-node" role="treeitem" aria-expanded={isExpanded} aria-selected={isContainerSelected}>
                  <OutlineSectionRow
                    container={container}
                    index={index}
                    sectionCount={containers.length}
                    label={label}
                    isExpanded={isExpanded}
                    hasChildren={components.length > 0}
                    isSelected={isContainerSelected}
                    drag={drag}
                    actions={actions}
                    setSectionCollapsed={setSectionCollapsed}
                    toggleSectionCollapsed={toggleSectionCollapsed}
                    onQuickInsertInContainer={onQuickInsertInContainer}
                  />
                  {isExpanded && (
                    <OutlineSectionChildren
                      container={container}
                      components={components}
                      needle={needle}
                      activeTabId={activeTabs[container.id]}
                      collapsedTabs={collapsedTabs}
                      setTabCollapsed={setTabCollapsed}
                      drag={drag}
                      activateSectionTab={activateSectionTab}
                      renderWidgetItem={renderWidgetItem}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default OutlinePanel;
