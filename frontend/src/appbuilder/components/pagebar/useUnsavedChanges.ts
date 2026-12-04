import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppBuilderStore } from '../../store';

/**
 * "Unsaved changes": the layout the editor would save now differs from the one last loaded or saved. Compared as
 * the saved JSON itself (buildLayoutJson), so an undo back to the saved state is "saved" again and nothing the
 * editor does not write counts as a change.
 */
export const useUnsavedChanges = () => {
  const containers = useAppBuilderStore(s => s.containers);
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const settings = useAppBuilderStore(s => s.settings);
  const [baseline, setBaseline] = useState<string | null>(null);
  const dirty = useMemo(
    () => baseline !== null && useAppBuilderStore.getState().buildLayoutJson() !== baseline,
    // the store's sections are immutable: a new reference is the only way they change
    [baseline, containers, pageQueries, settings]
  );
  /** The current layout is the saved one (after loading, saving, restoring). */
  const markSaved = useCallback((layoutJson?: string) => setBaseline(layoutJson ?? useAppBuilderStore.getState().buildLayoutJson()), []);

  // leaving the page with unsaved changes asks first (the browser's own question)
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return { dirty, markSaved };
};
