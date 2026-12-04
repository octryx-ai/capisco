import React from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { OutlinePanel } from '../components/panels/OutlinePanel';
import { DataExplorerPanel } from '../components/panels/DataExplorerPanel';
import { ComponentPalette, SettingsPanel } from '../components';
import type { ComponentType, ContainerComponent } from '../types';

/** The left explorer dock: outline, component palette, data explorer or page settings. */
export const LeftDock: React.FC<{
  availableComponents: ComponentType[];
  onAddContainer: () => void;
  onOpenFocusEditor: (containerId: string, component: ContainerComponent) => void;
  onOpenQuickInsert: () => void;
  onQuickInsertWidget: (componentDef: ComponentType) => void;
  onOpenStateDock: () => void;
}> = ({ availableComponents, onAddContainer, onOpenFocusEditor, onOpenQuickInsert, onQuickInsertWidget, onOpenStateDock }) => {
  const {
    leftTab, toggleLeftPanel, setIsDraggingPaletteItem, searchQuery, setSearchQuery, datasets, settings, setSettings,
  } = useAppBuilderStore(
    (state) => ({
      leftTab: state.leftTab,
      toggleLeftPanel: state.toggleLeftPanel,
      setIsDraggingPaletteItem: state.setIsDraggingPaletteItem,
      searchQuery: state.searchQuery,
      setSearchQuery: state.setSearchQuery,
      datasets: state.datasets,
      settings: state.settings,
      setSettings: state.setSettings,
    }),
    shallow
  );
  const minimize = () => toggleLeftPanel(false);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, component: ComponentType) => {
    e.dataTransfer.setData('componentType', component.type);
    e.dataTransfer.setData('isNew', 'true');
    setIsDraggingPaletteItem(true);
  };

  return (
    <div className="left-sidebar ab-left-dock">
      {leftTab === 'outline' && (
        <OutlinePanel
          onMinimize={minimize}
          onAddContainer={onAddContainer}
          onOpenFocusEditor={onOpenFocusEditor}
          onQuickInsertInContainer={onOpenQuickInsert}
        />
      )}
      {leftTab === 'components' && (
        <ComponentPalette
          components={availableComponents}
          onDragStart={handleDragStart}
          onDragEnd={() => setIsDraggingPaletteItem(false)}
          onQuickInsert={onQuickInsertWidget}
          onMinimize={minimize}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
        />
      )}
      {leftTab === 'data' && (
        <DataExplorerPanel
          datasets={datasets}
          onMinimize={minimize}
          onOpenStateDock={onOpenStateDock}
        />
      )}
      {leftTab === 'settings' && (
        <SettingsPanel
          settings={settings}
          datasets={datasets}
          onUpdateSettings={(updates) => setSettings({ ...settings, ...updates })}
          onMinimize={minimize}
        />
      )}
    </div>
  );
};
