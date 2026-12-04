import React, { useCallback, useState } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../../../store';
import type { Container } from '../../../types';
import { createDroppedComponent, createSectionForDroppedComponent, moveComponentBetweenContainers } from './canvasDropModel';

/** Drops onto the canvas: palette items into a container, moves between containers, and the empty background. */
export const useCanvasDropHandlers = (containers: Container[], editMode: boolean) => {
  const [canvasDropActive, setCanvasDropActive] = useState(false);
  const {
    setContainers,
    setActiveSidebar,
    toggleRightPanel,
    selectContainer,
    selectComponent,
    setIsDraggingPaletteItem,
  } = useAppBuilderStore(
    (state) => ({
      setContainers: state.setContainers,
      setActiveSidebar: state.setActiveSidebar,
      toggleRightPanel: state.toggleRightPanel,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      setIsDraggingPaletteItem: state.setIsDraggingPaletteItem,
    }),
    shallow
  );

  const handleCanvasBackgroundDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!editMode) return;
    const componentType = event.dataTransfer.getData('componentType');
    const isNew = event.dataTransfer.getData('isNew') === 'true';
    setCanvasDropActive(false);
    setIsDraggingPaletteItem(false);
    if (!isNew || !componentType) return;
    event.preventDefault();
    event.stopPropagation();

    const newContainer = createSectionForDroppedComponent(componentType, containers.length);
    setContainers([...containers, newContainer], { pushToHistory: true, syncSelection: false });
    selectContainer(newContainer.id, { resetComponentSelection: false });
    selectComponent({ containerId: newContainer.id, componentId: newContainer.components[0].id }, { replace: true });
    setActiveSidebar('properties');
    toggleRightPanel(true);
  }, [editMode, containers, setContainers, selectContainer, selectComponent, setActiveSidebar, toggleRightPanel, setIsDraggingPaletteItem]);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>, containerId: string, sectionTab?: string) => {
    e.preventDefault();
    const componentType = e.dataTransfer.getData('componentType');
    const componentId = e.dataTransfer.getData('componentId');
    const sourceContainerId = e.dataTransfer.getData('containerId');
    const isNew = e.dataTransfer.getData('isNew') === 'true';

    setIsDraggingPaletteItem(false);

    if (isNew) {
      const newComponent = createDroppedComponent(componentType, sectionTab);
      const updatedContainers = containers.map(container => (
        container.id === containerId
          ? { ...container, components: [...container.components, newComponent] }
          : container
      ));

      setContainers(updatedContainers, { pushToHistory: true, syncSelection: true });
      selectContainer(containerId, { resetComponentSelection: false });
      selectComponent({ containerId, componentId: newComponent.id }, { replace: true });
      setActiveSidebar('properties');
      toggleRightPanel(true);
      return;
    }

    if (componentId && sourceContainerId && sourceContainerId !== containerId) {
      const updatedContainers = moveComponentBetweenContainers(containers, componentId, sourceContainerId, containerId, sectionTab);
      if (!updatedContainers) {
        return;
      }

      setContainers(updatedContainers, { pushToHistory: true, syncSelection: true });
      selectContainer(containerId, { resetComponentSelection: false });
      selectComponent({ containerId, componentId }, { replace: true });
      setActiveSidebar('properties');
      toggleRightPanel(true);
    }
  }, [containers, setContainers, selectContainer, selectComponent, setActiveSidebar, toggleRightPanel, setIsDraggingPaletteItem]);

  return { canvasDropActive, setCanvasDropActive, handleCanvasBackgroundDrop, handleDrop };
};
