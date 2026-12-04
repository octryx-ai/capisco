import { AppBuilderStateCreator, ComponentSelection, SelectionSlice } from '../types';

const selectionEquals = (a: ComponentSelection, b: ComponentSelection) =>
  a.componentId === b.componentId && a.containerId === b.containerId;

export const createSelectionSlice: AppBuilderStateCreator<SelectionSlice> = (set, get) => ({
  selectedContainerId: null,
  selectedComponents: [],
  anchorComponentId: null,

  selectContainer: (containerId, options = {}) => {
    const { resetComponentSelection = true } = options;

    set((state) => {
      state.selectedContainerId = containerId;
      if (resetComponentSelection) {
        state.selectedComponents = [];
        state.anchorComponentId = null;
      }
    }, false, 'appbuilder/selection/selectContainer');
  },

  selectComponent: (selection, options = {}) => {
    const { multi = false, toggle = false, replace } = options;
    const selections = get().selectedComponents;

    if (!multi && !replace && !toggle) {
      set((state) => {
        state.selectedContainerId = selection.containerId;
        state.selectedComponents = [selection];
        state.anchorComponentId = selection.componentId;
      }, false, 'appbuilder/selection/selectComponent');
      return;
    }

    if (toggle) {
      const exists = selections.some((current) => selectionEquals(current, selection));
      if (exists) {
        set((state) => {
          state.selectedComponents = state.selectedComponents.filter(
            (current) => !selectionEquals(current, selection)
          );
          if (state.selectedComponents.length === 0) {
            state.selectedContainerId = null;
          } else {
            state.selectedContainerId = state.selectedComponents[0].containerId;
          }
          if (state.anchorComponentId === selection.componentId) {
            state.anchorComponentId = state.selectedComponents.length ? state.selectedComponents[0].componentId : null;
          }
        }, false, 'appbuilder/selection/toggleComponent');
        return;
      }
    }

    const currentContainerId = get().selectedContainerId;
    const normalizedSelections = multi ? selections.slice() : [];

    if (multi) {
      if (currentContainerId && currentContainerId !== selection.containerId) {
        normalizedSelections.length = 0;
      }
      const alreadySelected = normalizedSelections.some((item) => selectionEquals(item, selection));
      if (!alreadySelected) {
        normalizedSelections.push(selection);
      }
    }

    set((state) => {
      state.selectedContainerId = selection.containerId;
      state.selectedComponents = multi ? normalizedSelections : [selection];
      state.anchorComponentId = selection.componentId;
    }, false, 'appbuilder/selection/multiSelectComponent');
  },

  setSelectedComponents: (selections) => {
    set((state) => {
      state.selectedComponents = selections.slice();
      state.selectedContainerId = selections.length ? selections[0].containerId : state.selectedContainerId;
      state.anchorComponentId = selections.length ? selections[0].componentId : null;
    }, false, 'appbuilder/selection/setSelectedComponents');
  },

  clearSelection: () => {
    set((state) => {
      state.selectedContainerId = null;
      state.selectedComponents = [];
      state.anchorComponentId = null;
    }, false, 'appbuilder/selection/clearSelection');
  },

  syncSelectionWithContainers: () => {
    const containers = get().containers;
    set((state) => {
      if (state.selectedContainerId && !containers.some((c) => c.id === state.selectedContainerId)) {
        state.selectedContainerId = null;
      }

      if (state.selectedComponents.length === 0) {
        return;
      }

      const validSelections = state.selectedComponents.filter((selection) => {
        const container = containers.find((c) => c.id === selection.containerId);
        if (!container) {
          return false;
        }
        return container.components.some((component) => component.id === selection.componentId);
      });

      state.selectedComponents = validSelections;
      if (validSelections.length === 0) {
        state.anchorComponentId = null;
      } else if (!validSelections.some((selection) => selection.componentId === state.anchorComponentId)) {
        state.anchorComponentId = validSelections[0].componentId;
      }
    }, false, 'appbuilder/selection/syncSelection');
  },
});
