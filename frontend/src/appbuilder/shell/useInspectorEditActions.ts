import { useCallback } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import type { Container, ContainerComponent } from '../types';
import { applyComponentUpdates, ComponentUpdate, SelectedComponentEntry } from './selectedComponents';
import { AlignmentMode, computeAlignmentUpdates } from './componentAlignment';
import { useBatchResize } from './useBatchResize';

/** The inspector's undoable edits: single updates, alignment and batch resize of a multi-selection. */
export const useInspectorEditActions = (selectedComponents: SelectedComponentEntry[]) => {
  const { containers, setContainers, updateContainer, updateComponent } = useAppBuilderStore(
    (state) => ({
      containers: state.containers,
      setContainers: state.setContainers,
      updateContainer: state.updateContainer,
      updateComponent: state.updateComponent,
    }),
    shallow
  );

  const handleUpdateContainer = useCallback(
    (containerId: string, updates: Partial<Container>) => {
      updateContainer(containerId, updates, { pushToHistory: true });
    },
    [updateContainer]
  );
  const handleUpdateComponent = useCallback(
    (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => {
      updateComponent(containerId, componentId, updates, { pushToHistory: true });
    },
    [updateComponent]
  );
  const handleBatchUpdateComponents = useCallback((changes: ComponentUpdate[]) => {
    if (!changes || changes.length === 0) {
      return;
    }
    setContainers(applyComponentUpdates(containers, changes), { pushToHistory: true, syncSelection: true });
  }, [containers, setContainers]);
  const handleAlignSelectedComponents = useCallback((alignMode: AlignmentMode) => {
    if (selectedComponents.length < 2) {
      return;
    }
    const updates = computeAlignmentUpdates(containers, selectedComponents, alignMode);
    if (updates.length > 0) {
      handleBatchUpdateComponents(updates);
    }
  }, [containers, selectedComponents, handleBatchUpdateComponents]);
  const { canAlignSelection, alignmentDisabledReason, batchResize } =
    useBatchResize(containers, selectedComponents, handleBatchUpdateComponents);

  return {
    handleUpdateContainer,
    handleUpdateComponent,
    handleAlignSelectedComponents,
    canAlignSelection,
    alignmentDisabledReason,
    batchResize,
  };
};
