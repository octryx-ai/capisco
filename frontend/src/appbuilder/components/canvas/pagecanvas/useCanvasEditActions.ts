import { useCallback } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../../../store';
import type { Container, ContainerComponent } from '../../../types';
import type { PageBlueprint, SectionBlueprint } from '../../../constants/starterBlueprints';
import { focusSectionTitle, newGridSection } from '../../../freegrid/sections';
import { cloneComponentData, cloneContainerData, insertComponentClone } from './canvasCloning';
import { applyComponentChanges } from './componentChanges';
import { computeTidyLayoutChanges } from './tidyLayout';

/** Container and component edits triggered from the canvas: add, clone, delete, tidy, blueprints and updates. */
export const useCanvasEditActions = (containers: Container[]) => {
  const {
    setContainers,
    removeContainer,
    updateContainer,
    updateComponent,
    setActiveSidebar,
    toggleRightPanel,
    selectContainer,
    selectComponent,
    syncSelectionWithContainers,
  } = useAppBuilderStore(
    (state) => ({
      setContainers: state.setContainers,
      removeContainer: state.removeContainer,
      updateContainer: state.updateContainer,
      updateComponent: state.updateComponent,
      setActiveSidebar: state.setActiveSidebar,
      toggleRightPanel: state.toggleRightPanel,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      syncSelectionWithContainers: state.syncSelectionWithContainers,
    }),
    shallow
  );

  const handleAddContainer = useCallback((insertIndex?: number) => {
    // "Add section": a free-grid section whose title field takes the focus; other layouts are one switch away in its settings.
    const newContainer: Container = newGridSection();

    const nextContainers = [...containers];
    if (insertIndex === undefined || insertIndex < 0 || insertIndex > nextContainers.length) {
      nextContainers.push(newContainer);
    } else {
      nextContainers.splice(insertIndex, 0, newContainer);
    }

    setContainers(nextContainers, { pushToHistory: true, syncSelection: true });
    selectContainer(newContainer.id, { resetComponentSelection: true });
    focusSectionTitle(newContainer.id);
  }, [containers, setContainers, selectContainer]);

  const handleCloneContainer = useCallback((containerId: string) => {
    const containerToClone = containers.find(container => container.id === containerId);
    if (!containerToClone) {
      return;
    }

    const clonedContainer = cloneContainerData(containerToClone);
    const nextContainers = [...containers];
    const index = nextContainers.findIndex(container => container.id === containerId);
    nextContainers.splice(index + 1, 0, clonedContainer);

    setContainers(nextContainers, { pushToHistory: true, syncSelection: true });
    selectContainer(clonedContainer.id, { resetComponentSelection: true });
    setActiveSidebar('properties');
    toggleRightPanel(true);
  }, [containers, setContainers, selectContainer, setActiveSidebar, toggleRightPanel]);

  const handleDeleteContainer = useCallback((containerId: string) => {
    removeContainer(containerId, { pushToHistory: true });
    syncSelectionWithContainers();
  }, [removeContainer, syncSelectionWithContainers]);

  const handleDeleteComponent = useCallback((componentId: string, containerId: string) => {
    updateContainer(
      containerId,
      (container) => ({
        ...container,
        components: container.components.filter(component => component.id !== componentId),
      }),
      { pushToHistory: true }
    );
    syncSelectionWithContainers();
  }, [updateContainer, syncSelectionWithContainers]);

  const handleCloneComponent = useCallback((componentId: string, containerId: string) => {
    const container = containers.find(c => c.id === containerId);
    if (!container) {
      return;
    }

    const sourceComponent = container.components.find(component => component.id === componentId);
    if (!sourceComponent) {
      return;
    }

    const componentClone = cloneComponentData(sourceComponent, { offsetX: 20, offsetY: 20 });
    const updatedContainers = containers.map(current => (
      current.id === containerId ? insertComponentClone(current, componentId, componentClone) : current
    ));

    setContainers(updatedContainers, { pushToHistory: true, syncSelection: true });
    selectContainer(containerId, { resetComponentSelection: false });
    selectComponent({ containerId, componentId: componentClone.id }, { replace: true });
    setActiveSidebar('properties');
    toggleRightPanel(true);
  }, [containers, setContainers, selectContainer, selectComponent, setActiveSidebar, toggleRightPanel]);

  const handleTidyContainerLayout = useCallback((containerId: string) => {
    const targetContainer = containers.find(container => container.id === containerId);
    if (!targetContainer) {
      return;
    }
    const changes = computeTidyLayoutChanges(targetContainer);
    if (changes.length === 0) {
      return;
    }
    setContainers(applyComponentChanges(containers, changes), { pushToHistory: true, syncSelection: true });
  }, [containers, setContainers]);

  const handleUpdateContainer = useCallback((containerId: string, updates: Partial<Container>) => {
    updateContainer(containerId, updates, { pushToHistory: true });
  }, [updateContainer]);

  const handleUpdateComponent = useCallback((componentId: string, containerId: string, updates: Partial<ContainerComponent>) => {
    // The store takes (containerId, componentId, ...); swapping them makes every canvas change a no-op.
    updateComponent(containerId, componentId, updates, { pushToHistory: true });
  }, [updateComponent]);

  const handleInsertSectionBlueprint = useCallback((position: number, blueprint: SectionBlueprint) => {
    const nextContainer = blueprint.build();
    const updated = [...containers];
    updated.splice(position, 0, nextContainer);
    setContainers(updated, { pushToHistory: true, syncSelection: false });
    selectContainer(nextContainer.id, { resetComponentSelection: true });
    if (nextContainer.components.length > 0) {
      selectComponent({ containerId: nextContainer.id, componentId: nextContainer.components[0].id }, { replace: true });
    }
    setActiveSidebar('properties');
    toggleRightPanel(true);
  }, [containers, setContainers, selectContainer, selectComponent, setActiveSidebar, toggleRightPanel]);

  const handleApplyPageBlueprint = useCallback((blueprint: PageBlueprint) => {
    const built = blueprint.build();
    setContainers(built, { pushToHistory: true, syncSelection: false });
    if (built[0]) {
      selectContainer(built[0].id, { resetComponentSelection: true });
      if (built[0].components[0]) {
        selectComponent({ containerId: built[0].id, componentId: built[0].components[0].id }, { replace: true });
      }
    }
    setActiveSidebar('properties');
    toggleRightPanel(true);
  }, [setContainers, selectContainer, selectComponent, setActiveSidebar, toggleRightPanel]);

  return {
    handleAddContainer,
    handleCloneContainer,
    handleDeleteContainer,
    handleDeleteComponent,
    handleCloneComponent,
    handleTidyContainerLayout,
    handleUpdateContainer,
    handleUpdateComponent,
    handleInsertSectionBlueprint,
    handleApplyPageBlueprint,
  };
};
