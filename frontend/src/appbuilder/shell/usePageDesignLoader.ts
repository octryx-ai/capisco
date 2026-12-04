import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppBuilderStore } from '../store';
import { readRecoveryCandidate } from './autosaveBackup';
import type { RecoveryCandidate } from './autosaveBackup';

interface DesignLoaderOptions {
  pageId?: string;
  apiConfig: { backendUrl: string; headers: any };
  markSaved: () => void;
  setSavedSnapshotJson: (json: string) => void;
  setRecoveryCandidate: (candidate: RecoveryCandidate | null) => void;
}

/** Loads the page layout and its revision list; only the latest request may mark the design as loaded. */
export const usePageDesignLoader = ({
  pageId, apiConfig, markSaved, setSavedSnapshotJson, setRecoveryCandidate,
}: DesignLoaderOptions) => {
  const [loadedDesignId, setLoadedDesignId] = useState<string | null>(null);
  const designRequest = useRef(0);
  const loadPageLayout = useAppBuilderStore((state) => state.loadPageLayout);
  const loadRevisions = useAppBuilderStore((state) => state.loadRevisions);

  const fetchDesign = useCallback(
    async (pid?: string) => {
      const targetPageId = pid ?? pageId;
      const request = ++designRequest.current;
      await loadPageLayout({
        backendUrl: apiConfig.backendUrl,
        headers: apiConfig.headers,
        pageId: targetPageId,
        fallbackKey: `appbuilder-page-${targetPageId ?? 'default'}`,
      });
      if (request === designRequest.current) {
        setLoadedDesignId(targetPageId ?? 'default');
        markSaved();
        const loadedJson = useAppBuilderStore.getState().buildLayoutJson();
        setSavedSnapshotJson(loadedJson);
        setRecoveryCandidate(readRecoveryCandidate(targetPageId, loadedJson));
      }
    },
    [apiConfig, loadPageLayout, pageId, markSaved]
  );

  const fetchRevisions = useCallback(
    async (pid: string) => {
      await loadRevisions({
        backendUrl: apiConfig.backendUrl,
        headers: apiConfig.headers,
        pageId: pid,
      });
    },
    [apiConfig, loadRevisions]
  );

  useEffect(() => {
    void fetchDesign(pageId);
    if (pageId) {
      void fetchRevisions(pageId);
    }
  }, [fetchDesign, fetchRevisions, pageId]);

  return { loadedDesignId, fetchDesign, fetchRevisions };
};
