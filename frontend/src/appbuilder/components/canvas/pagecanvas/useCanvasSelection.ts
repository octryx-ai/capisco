import { useCallback, useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../../../store';
import type { Container, ContainerComponent } from '../../../types';

type SelectedComponent = { component: ContainerComponent; containerId: string };

const resolveSelectedComponents = (containers: Container[], selections: Array<{ containerId: string; componentId: string }>) => {
  return selections
    .map(selection => {
      const container = containers.find(c => c.id === selection.containerId);
      if (!container) {
        return null;
      }
      const component = container.components.find(c => c.id === selection.componentId);
      if (!component) {
        return null;
      }
      return { component, containerId: selection.containerId };
    })
    .filter((entry): entry is SelectedComponent => entry !== null);
};

/** The canvas selection (resolved against the containers) and the click handlers that change it in edit mode. */
export const useCanvasSelection = (containers: Container[], editMode: boolean) => {
  const selectedContainerId = useAppBuilderStore(state => state.selectedContainerId);
  const selectedComponentRefs = useAppBuilderStore(state => state.selectedComponents, shallow);
  const { setActiveSidebar, toggleRightPanel, selectContainer, selectComponent, clearSelection } = useAppBuilderStore(
    state => ({
      setActiveSidebar: state.setActiveSidebar,
      toggleRightPanel: state.toggleRightPanel,
      selectContainer: state.selectContainer,
      selectComponent: state.selectComponent,
      clearSelection: state.clearSelection
    }),
    shallow
  );

  const selectedContainer = useMemo(() => {
    if (!selectedContainerId) {
      return null;
    }
    return containers.find(container => container.id === selectedContainerId) ?? null;
  }, [containers, selectedContainerId]);

  const selectedComponents = useMemo(() => resolveSelectedComponents(containers, selectedComponentRefs), [containers, selectedComponentRefs]);

  const selectedComponent = useMemo(() => (selectedComponents.length ? selectedComponents[selectedComponents.length - 1] : null), [selectedComponents]);

  const handleCanvasBackgroundClick = useCallback(() => {
    if (!editMode) {
      return;
    }
    clearSelection();
  }, [editMode, clearSelection]);

  const handleContainerClick = useCallback(
    (container: Container | null) => {
      if (!editMode) {
        return;
      }
      if (!container) {
        clearSelection();
        return;
      }
      // Only select the container, don't open the properties panel.
      selectContainer(container.id, { resetComponentSelection: true });
    },
    [editMode, selectContainer, clearSelection]
  );

  const handleContainerSettings = useCallback(
    (container: Container | null) => {
      if (!editMode || !container) {
        return;
      }
      selectContainer(container.id, { resetComponentSelection: true });
      setActiveSidebar('properties');
      toggleRightPanel(true);
    },
    [editMode, selectContainer, setActiveSidebar, toggleRightPanel]
  );

  const handleComponentSelect = useCallback(
    (component: ContainerComponent | null, containerId: string | null, options?: { append?: boolean; toggle?: boolean }) => {
      if (!editMode) {
        return;
      }
      if (!component || !containerId) {
        clearSelection();
        return;
      }

      const append = options?.append ?? false;
      const toggle = options?.toggle ?? append;

      selectComponent(
        { containerId, componentId: component.id },
        {
          multi: append,
          toggle,
          replace: !append
        }
      );

      selectContainer(containerId, { resetComponentSelection: false });
      // A single click keeps the right panel closed; multi-select opens it for batch sizing/alignment.
      if (append) toggleRightPanel(true);
    },
    [editMode, selectComponent, selectContainer, clearSelection, toggleRightPanel]
  );

  const handleComponentSettingsClick = useCallback(
    (component: ContainerComponent, containerId: string) => {
      selectContainer(containerId, { resetComponentSelection: false });
      selectComponent({ containerId, componentId: component.id }, { replace: true });
      setActiveSidebar('properties');
      toggleRightPanel(true);
    },
    [selectContainer, selectComponent, setActiveSidebar, toggleRightPanel]
  );

  return {
    selectedContainer,
    selectedComponents,
    selectedComponent,
    handleCanvasBackgroundClick,
    handleContainerClick,
    handleContainerSettings,
    handleComponentSelect,
    handleComponentSettingsClick
  };
};
