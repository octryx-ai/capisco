import { useCallback } from 'react';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { fetchPageLayout } from '../services/designService';
import { jsonAllAdded, jsonLineDiff } from './jsonLineDiff';

/** The JSON diff between the editor's layout and the last saved one, shown in the diff dialog. */
export const useLayoutDiff = (pageId: string | undefined, apiConfig: { backendUrl: string; headers: any }) => {
  const { jsonDiff, showJsonDiffAction, hideJsonDiffAction } = useAppBuilderStore(
    (state) => ({
      jsonDiff: state.jsonDiff,
      showJsonDiffAction: state.showJsonDiff,
      hideJsonDiffAction: state.hideJsonDiff,
    }),
    shallow
  );

  const setShowJsonDiff = useCallback(
    (value: boolean, lines?: typeof jsonDiff.lines) => {
      if (value) {
        showJsonDiffAction(lines ?? []);
      } else {
        hideJsonDiffAction();
      }
    },
    [hideJsonDiffAction, showJsonDiffAction]
  );

  const getLastSavedLayout = async () => {
    if (!pageId) return null;
    try {
      const payload = await fetchPageLayout(apiConfig.backendUrl, apiConfig.headers, pageId);
      return payload?.layoutJson ?? null;
    } catch (error) {
      console.error('Error fetching last saved layout:', error);
      return null;
    }
  };

  const showLayoutDiff = async () => {
    // Compare exactly the JSON that would be saved, otherwise the diff shows differences that do not exist.
    const currentLayout = useAppBuilderStore.getState().buildLayoutJson();
    const lastSavedLayout = await getLastSavedLayout();
    if (lastSavedLayout) {
      try {
        setShowJsonDiff(true, jsonLineDiff(lastSavedLayout, currentLayout));
      } catch (error) {
        console.error('Error creating JSON diff:', error);
      }
    } else {
      setShowJsonDiff(true, jsonAllAdded(currentLayout));
    }
  };

  return { jsonDiff, showJsonDiff: jsonDiff.isVisible, setShowJsonDiff, showLayoutDiff };
};
