import React from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { PropertiesPanel } from '../components';
import { AVAILABLE_LAYOUTS } from '../constants';
import type { Container, ContainerComponent } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';
import type { AlignmentMode } from './componentAlignment';

/** The right inspector dock with its resize handle; it stays open alongside the left explorer. */
export const InspectorDock: React.FC<{
  selectedContainer: Container | null;
  selectedComponent: SelectedComponentEntry | null;
  selectedComponents: SelectedComponentEntry[];
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  onOpenFocusEditor?: () => void;
  canAlignSelection: boolean;
  alignmentDisabledReason?: string;
  onAlignComponents: (mode: AlignmentMode) => void;
  batchResize: any;
}> = (p) => {
  const { isResizing, setIsResizing, rightSidebarWidth, toggleRightPanel, datasets, dataSources } = useAppBuilderStore(
    (state) => ({
      isResizing: state.isResizingRightSidebar,
      setIsResizing: state.setIsResizingRightSidebar,
      rightSidebarWidth: state.rightSidebarWidth,
      toggleRightPanel: state.toggleRightPanel,
      datasets: state.datasets,
      dataSources: state.dataSources,
    }),
    shallow
  );

  return (
    <>
      <div
        className="resize-handle ab-resize-handle"
        data-active={isResizing || undefined}
        onMouseDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        style={{ right: `${rightSidebarWidth}px` }}
      />

      <div
        className="right-sidebar ab-right-dock"
        style={{
          width: `${rightSidebarWidth}px`,
          transition: isResizing ? 'none' : 'width 0.1s ease',
        }}
      >
        <PropertiesPanel
          selectedContainer={p.selectedContainer}
          selectedComponent={p.selectedComponent}
          selectedComponentsList={p.selectedComponents}
          layouts={AVAILABLE_LAYOUTS}
          datasets={datasets}
          dataSources={dataSources}
          onUpdateContainer={p.onUpdateContainer}
          onUpdateComponent={p.onUpdateComponent}
          onMinimize={() => toggleRightPanel(false)}
          onOpenFocusEditor={p.onOpenFocusEditor}
          canAlignSelection={p.canAlignSelection}
          alignmentDisabledReason={p.alignmentDisabledReason}
          onAlignComponents={p.onAlignComponents}
          batchResize={p.batchResize}
        />
      </div>
    </>
  );
};
