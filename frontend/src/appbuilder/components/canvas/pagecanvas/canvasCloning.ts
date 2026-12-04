import type { Container, ContainerComponent } from '../../../types';

const createCloneId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface CloneComponentOptions {
  offsetX?: number;
  offsetY?: number;
}

/** Deep copy of a component with a fresh id, optionally shifted by the given offsets. */
export const cloneComponentData = (component: ContainerComponent, options: CloneComponentOptions = {}): ContainerComponent => {
  const clonedComponent = JSON.parse(JSON.stringify(component)) as ContainerComponent;
  clonedComponent.id = createCloneId(component.type || 'component');

  const { offsetX = 0, offsetY = 0 } = options;

  if (typeof clonedComponent.gridX === 'number') {
    clonedComponent.gridX += offsetX;
  }

  if (typeof clonedComponent.gridY === 'number') {
    clonedComponent.gridY += offsetY;
  }

  if (clonedComponent.position) {
    clonedComponent.position = { ...clonedComponent.position };
    if (typeof clonedComponent.position.x === 'number') {
      clonedComponent.position.x += offsetX;
    }
    if (typeof clonedComponent.position.y === 'number') {
      clonedComponent.position.y += offsetY;
    }
  }

  return clonedComponent;
};

/** Deep copy of a container with fresh container and component ids; grid layouts follow the new ids. */
export const cloneContainerData = (containerToClone: Container): Container => {
  const idMap = new Map<string, string>();

  const clonedComponents = containerToClone.components.map(component => {
    const cloned = cloneComponentData(component);
    idMap.set(component.id, cloned.id);
    return cloned;
  });

  const clonedGridLayout = containerToClone.gridLayout
    ? {
        ...containerToClone.gridLayout,
        breakpoints: containerToClone.gridLayout.breakpoints
          ? { ...containerToClone.gridLayout.breakpoints }
          : undefined,
        cols: containerToClone.gridLayout.cols
          ? { ...containerToClone.gridLayout.cols }
          : undefined,
        layouts: containerToClone.gridLayout.layouts
          ? Object.fromEntries(
              Object.entries(containerToClone.gridLayout.layouts).map(([key, layout]) => [
                key,
                layout.map(item => ({
                  ...item,
                  i: idMap.get(item.i) ?? item.i,
                })),
              ])
            )
          : undefined,
        margin: containerToClone.gridLayout.margin
          ? [...containerToClone.gridLayout.margin] as [number, number]
          : undefined,
        containerPadding: containerToClone.gridLayout.containerPadding
          ? [...containerToClone.gridLayout.containerPadding] as [number, number]
          : undefined,
      }
    : undefined;

  return {
    ...containerToClone,
    id: createCloneId('container'),
    components: clonedComponents,
    styles: containerToClone.styles ? { ...containerToClone.styles } : undefined,
    gridLayout: clonedGridLayout,
  };
};

/** Inserts the clone right after its source component, duplicating the source's grid layout entries (shifted one column). */
export const insertComponentClone = (container: Container, sourceId: string, clone: ContainerComponent): Container => {
  const index = container.components.findIndex(component => component.id === sourceId);
  if (index === -1) {
    return container;
  }

  const updatedComponents = [...container.components];
  updatedComponents.splice(index + 1, 0, clone);

  let updatedGridLayout = container.gridLayout;
  if (container.gridLayout?.layouts) {
    const layouts = Object.fromEntries(
      Object.entries(container.gridLayout.layouts).map(([key, layout]) => {
        const duplicatedLayout = layout.map(item => ({ ...item }));
        const originalEntry = layout.find(item => item.i === sourceId);
        if (originalEntry) {
          duplicatedLayout.push({
            ...originalEntry,
            i: clone.id,
            x: typeof originalEntry.x === 'number' ? originalEntry.x + 1 : originalEntry.x,
            y: originalEntry.y,
          });
        }
        return [key, duplicatedLayout];
      })
    );

    updatedGridLayout = {
      ...container.gridLayout,
      layouts,
    };
  }

  return {
    ...container,
    components: updatedComponents,
    gridLayout: updatedGridLayout,
  };
};
