import { useCallback } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import type { LineageNode } from '../utils/lineageAnalyzer';

/** Jumps from the lineage graph or the bottom dock to the widget, section or query it refers to. */
export const useLineageNavigation = () => {
  const { containers, selectContainer, selectComponent, mode, setMode, toggleRightPanel, setLeftTab } = useAppBuilderStore(
    (state) => ({
      containers: state.containers,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      mode: state.mode,
      setMode: state.setMode,
      toggleRightPanel: state.toggleRightPanel,
      setLeftTab: state.setLeftTab,
    }),
    shallow
  );

  const handleJumpToComponentId = useCallback((componentId: string) => {
    for (const c of containers) {
      const match = c.components.find((item) => item.id === componentId);
      if (match) {
        selectContainer(c.id, { resetComponentSelection: false });
        selectComponent({ containerId: c.id, componentId: match.id }, { replace: true });
        if (mode !== 'edit' && mode !== 'split') setMode('edit');
        toggleRightPanel(true);
        return;
      }
    }
  }, [containers, selectContainer, selectComponent, mode, setMode, toggleRightPanel]);

  const handleInspectLineageNode = useCallback((node: LineageNode) => {
    if (node.componentId && node.containerId) {
      selectContainer(node.containerId, { resetComponentSelection: false });
      selectComponent({ containerId: node.containerId, componentId: node.componentId }, { replace: true });
      setMode('edit');
      toggleRightPanel(true);
    } else if (node.containerId) {
      selectContainer(node.containerId, { resetComponentSelection: true });
      setMode('edit');
      toggleRightPanel(true);
    } else if (node.queryName) {
      setMode('edit');
      setLeftTab('data');
    }
  }, [selectContainer, selectComponent, setMode, toggleRightPanel, setLeftTab]);

  return { handleJumpToComponentId, handleInspectLineageNode };
};
