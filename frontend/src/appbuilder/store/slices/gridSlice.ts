import { AppBuilderStateCreator, GridSlice } from '../types';
import {
  CANVAS_FALLBACK_WIDTHS,
  MAX_CONTAINER_WIDTH,
  MIN_CONTAINER_WIDTH,
} from '../../constants/grid';

const normalizeWidth = (id: string, width: number): number => {
  if (!Number.isFinite(width) || width <= 0) {
    return CANVAS_FALLBACK_WIDTHS[id] ?? MIN_CONTAINER_WIDTH;
  }

  const clamped = Math.min(Math.max(width, MIN_CONTAINER_WIDTH), MAX_CONTAINER_WIDTH);
  return clamped;
};

const normalizeHeight = (height: number): number => {
  if (!Number.isFinite(height) || height <= 0) {
    return 0;
  }
  return Math.max(0, height);
};

const initialWidths = { ...CANVAS_FALLBACK_WIDTHS } as Record<string, number>;

export const createGridSlice: AppBuilderStateCreator<GridSlice> = (set) => ({
  subContainerWidths: initialWidths,
  subContainerHeights: {},
  currentDragCanvasId: null,

  setSubContainerWidth: (id, width) => {
    if (!id) {
      return;
    }

    const normalized = normalizeWidth(id, width);
    set((state) => {
      const current = state.subContainerWidths[id];
      if (typeof current === 'number' && Math.abs(current - normalized) <= 0.5) {
        return;
      }
      state.subContainerWidths[id] = normalized;
    }, false, 'appbuilder/grid/setSubContainerWidth');
  },

  resetSubContainerWidths: (ids) => {
    set((state) => {
      if (!ids || ids.length === 0) {
        state.subContainerWidths = {};
        return;
      }
      ids.forEach((id) => {
        delete state.subContainerWidths[id];
      });
    }, false, 'appbuilder/grid/resetSubContainerWidths');
  },

  setSubContainerHeight: (id, height) => {
    if (!id) {
      return;
    }

    const normalized = normalizeHeight(height);
    set((state) => {
      const current = state.subContainerHeights[id];
      if (typeof current === 'number' && Math.abs(current - normalized) <= 0.5) {
        return;
      }
      state.subContainerHeights[id] = normalized;
    }, false, 'appbuilder/grid/setSubContainerHeight');
  },

  resetSubContainerHeights: (ids) => {
    set((state) => {
      if (!ids || ids.length === 0) {
        state.subContainerHeights = {};
        return;
      }
      ids.forEach((id) => {
        delete state.subContainerHeights[id];
      });
    }, false, 'appbuilder/grid/resetSubContainerHeights');
  },

  setCurrentDragCanvasId: (id) => {
    set((state) => {
      state.currentDragCanvasId = id;
    }, false, 'appbuilder/grid/setCurrentDragCanvasId');
  },
});

