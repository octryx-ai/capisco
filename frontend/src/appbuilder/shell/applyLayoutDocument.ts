import { useAppBuilderStore } from '../store';

/** Loads a whole layout document (containers, settings, queries) into the editor as one undoable change. */
export const applyLayoutDocument = (layout: any, options: { runQueries?: boolean } = {}) => {
  const store = useAppBuilderStore.getState();
  store.setLayoutDocument(layout);
  if (Array.isArray(layout.containers)) {
    store.setContainers(layout.containers, { pushToHistory: true, syncSelection: true });
  }
  if (layout.settings && typeof layout.settings === 'object') {
    store.setSettings(layout.settings);
  }
  if (Array.isArray(layout.queries) && typeof (store as any).setPageQueries === 'function') {
    (store as any).setPageQueries(layout.queries);
    const runOne = (store as any).runPageQuery;
    if (options.runQueries && typeof runOne === 'function') {
      layout.queries.forEach((q: any) => {
        if (q?.name) {
          void runOne(String(q.name), { force: true });
        }
      });
    }
  }
};
