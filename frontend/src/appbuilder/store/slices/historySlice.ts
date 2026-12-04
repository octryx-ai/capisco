import { cloneContainers } from '../cloneContainers';
import { AppBuilderStateCreator, HistorySlice, MAX_HISTORY_LENGTH } from '../types';

export const createHistorySlice: AppBuilderStateCreator<HistorySlice> = (set, get) => ({
  history: {
    past: [],
    future: [],
  },

  pushHistorySnapshot: (snapshot) => {
    const containersSnapshot = cloneContainers(snapshot ?? get().containers);
    set((state) => {
      state.history.past.push(containersSnapshot);
      if (state.history.past.length > MAX_HISTORY_LENGTH) {
        state.history.past.shift();
      }
      state.history.future = [];
    }, false, 'appbuilder/history/pushSnapshot');
  },

  undo: () => {
    const { past } = get().history;
    if (past.length === 0) {
      return;
    }

    const currentSnapshot = cloneContainers(get().containers);

    set((state) => {
      const previous = state.history.past.pop();
      if (!previous) {
        return;
      }
      state.history.future.unshift(currentSnapshot);
      state.containers = cloneContainers(previous);
    }, false, 'appbuilder/history/undo');

    get().syncSelectionWithContainers();
  },

  redo: () => {
    const { future } = get().history;
    if (future.length === 0) {
      return;
    }

    const currentSnapshot = cloneContainers(get().containers);

    set((state) => {
      const next = state.history.future.shift();
      if (!next) {
        return;
      }
      state.history.past.push(currentSnapshot);
      if (state.history.past.length > MAX_HISTORY_LENGTH) {
        state.history.past.shift();
      }
      state.containers = cloneContainers(next);
    }, false, 'appbuilder/history/redo');

    get().syncSelectionWithContainers();
  },

  clearHistory: () => {
    set((state) => {
      state.history.past = [];
      state.history.future = [];
    }, false, 'appbuilder/history/clear');
  },
});
