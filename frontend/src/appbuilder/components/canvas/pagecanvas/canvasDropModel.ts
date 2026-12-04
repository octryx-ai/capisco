import type { Container, ContainerComponent } from '../../../types';
import { getComponentModule } from '../../../modules';

const moduleDefaultsOf = (componentType: string) => {
  const module = getComponentModule(componentType);
  return (module?.createNew ? module.createNew() : {}) as Partial<ContainerComponent>;
};

/** A new component dropped from the palette into a container, optionally assigned to a section tab. */
export const createDroppedComponent = (componentType: string, sectionTab?: string): ContainerComponent => {
  const moduleDefaults = moduleDefaultsOf(componentType);
  const timestamp = Date.now();

  const baseComponent: ContainerComponent = {
    id: `${componentType}-${timestamp}`,
    type: componentType,
    content: `Neues ${componentType}`,
    properties: {},
    resizable: true,
    width: '100%',
    height: 'auto',
    minHeight: 200,
  };

  return {
    ...baseComponent,
    ...moduleDefaults,
    id: moduleDefaults?.id ?? baseComponent.id,
    type: componentType,
    content: moduleDefaults?.content ?? baseComponent.content,
    properties: { ...(moduleDefaults?.properties ?? baseComponent.properties), ...(sectionTab ? { sectionTab } : {}) },
    resizable: moduleDefaults?.resizable ?? baseComponent.resizable,
    width: moduleDefaults?.width ?? baseComponent.width,
    height: moduleDefaults?.height ?? baseComponent.height,
    minHeight: moduleDefaults?.minHeight ?? baseComponent.minHeight,
  };
};

/** A new three-column section holding the component dropped onto the empty canvas background. */
export const createSectionForDroppedComponent = (componentType: string, sectionCount: number): Container => {
  const modDefaults = moduleDefaultsOf(componentType);
  const stamp = Date.now();
  const newComp: ContainerComponent = {
    content: '',
    resizable: true,
    width: '100%',
    height: 'auto',
    ...modDefaults,
    id: `${componentType}-${stamp}-${Math.random().toString(36).slice(2, 5)}`,
    type: componentType,
    column: 0,
    columnSpan: 1,
    properties: modDefaults.properties ? JSON.parse(JSON.stringify(modDefaults.properties)) : {}
  };
  return {
    id: `container-${stamp}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'container',
    layout: 'columns',
    layoutType: 'columns',
    disclosureTitle: `Section ${sectionCount + 1}`,
    columnCount: 3,
    columnWidths: '1,1,1',
    minColumnWidth: 200,
    columnGap: 12,
    components: [newComp]
  };
};

/** Moves a component to another container (optionally into a section tab); null when source or component is missing. */
export const moveComponentBetweenContainers = (
  containers: Container[],
  componentId: string,
  sourceContainerId: string,
  targetContainerId: string,
  sectionTab?: string
): Container[] | null => {
  const sourceContainer = containers.find(c => c.id === sourceContainerId);
  if (!sourceContainer) {
    return null;
  }

  const movedComponent = sourceContainer.components.find(c => c.id === componentId);
  if (!movedComponent) {
    return null;
  }

  return containers.map(container => {
    if (container.id === sourceContainerId) {
      return {
        ...container,
        components: container.components.filter(c => c.id !== componentId),
      };
    }
    if (container.id === targetContainerId) {
      return {
        ...container,
        components: [...container.components, sectionTab ? { ...movedComponent, properties: { ...movedComponent.properties, sectionTab } } : movedComponent],
      };
    }
    return container;
  });
};
