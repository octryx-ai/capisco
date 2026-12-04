import type { Container, ContainerComponent } from '../types';
import type { ComponentSelection } from '../store';

export interface SelectedComponentEntry {
  component: ContainerComponent;
  containerId: string;
}

export interface ComponentUpdate {
  componentId: string;
  containerId: string;
  updates: Partial<ContainerComponent>;
}

/** Resolves selection references to the live components, dropping references that no longer exist. */
export const resolveSelectedComponents = (
  containers: Container[],
  selections: ComponentSelection[]
): SelectedComponentEntry[] => {
  return selections
    .map((selection) => {
      const container = containers.find((c) => c.id === selection.containerId);
      if (!container) {
        return null;
      }
      const component = container.components.find((c) => c.id === selection.componentId);
      if (!component) {
        return null;
      }
      return { component, containerId: selection.containerId };
    })
    .filter((entry): entry is SelectedComponentEntry => entry !== null);
};

/** Merges per-component updates into the containers; untouched containers keep their identity. */
export const applyComponentUpdates = (containers: Container[], changes: ComponentUpdate[]): Container[] => {
  const updatesByContainer = new Map<string, Map<string, Partial<ContainerComponent>>>();
  changes.forEach(change => {
    if (!updatesByContainer.has(change.containerId)) {
      updatesByContainer.set(change.containerId, new Map());
    }
    updatesByContainer.get(change.containerId)!.set(change.componentId, change.updates);
  });

  return containers.map(container => {
    const containerUpdates = updatesByContainer.get(container.id);
    if (!containerUpdates || containerUpdates.size === 0) {
      return container;
    }
    const updatedComponents = container.components.map(component => {
      const componentUpdates = containerUpdates.get(component.id);
      if (!componentUpdates) {
        return component;
      }
      return { ...component, ...componentUpdates };
    });
    return {
      ...container,
      components: updatedComponents
    };
  });
};
