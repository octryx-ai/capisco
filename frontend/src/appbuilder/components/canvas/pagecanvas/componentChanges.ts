import type { Container, ContainerComponent } from '../../../types';

export type ComponentChange = { componentId: string; containerId: string; updates: Partial<ContainerComponent> };

/** Applies component updates grouped by container, leaving untouched containers as they are. */
export const applyComponentChanges = (containers: Container[], changes: ComponentChange[]): Container[] => {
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
    return {
      ...container,
      components: container.components.map(component => {
        const componentUpdates = containerUpdates.get(component.id);
        return componentUpdates ? { ...component, ...componentUpdates } : component;
      }),
    };
  });
};
