import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAutosaveRecovery } from './useAutosaveRecovery';
import { usePageDesignLoader } from './usePageDesignLoader';
import { usePageSaveFlow } from './usePageSaveFlow';
import { useLayoutDiff } from './useLayoutDiff';
import { useRevisionRestore } from './useRevisionRestore';

/**
 * Persistence of the page layout: load, local crash backup, save and publish, diff and revision restore.
 * They share the snapshot of the layout as last loaded or saved, the base of the dirty check.
 */
export const usePageLayoutPersistence = ({
  pageId, dirty, markSaved, currentLayoutSnapshot, currentRevisionId,
}: {
  pageId?: string;
  dirty: boolean;
  markSaved: (json?: string) => void;
  currentLayoutSnapshot: string;
  currentRevisionId: string | null | undefined;
}) => {
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const apiConfig = useMemo(
    () => ({ backendUrl: getBackendUrl(), headers: getApiHeaders() }),
    [getBackendUrl, getApiHeaders]
  );
  const [savedSnapshotJson, setSavedSnapshotJson] = useState<string | null>(null);
  const recovery = useAutosaveRecovery({ pageId, savedSnapshotJson, currentLayoutSnapshot, currentRevisionId });
  const { setRecoveryCandidate } = recovery;
  const { loadedDesignId, fetchDesign, fetchRevisions } = usePageDesignLoader({
    pageId, apiConfig, markSaved, setSavedSnapshotJson, setRecoveryCandidate,
  });
  const save = usePageSaveFlow({ pageId, apiConfig, user, dirty, markSaved, setSavedSnapshotJson, setRecoveryCandidate });
  const diff = useLayoutDiff(pageId, apiConfig);
  const handleSelectRevision = useRevisionRestore({ pageId, apiConfig, user, fetchDesign, fetchRevisions });

  return { recovery, loadedDesignId, fetchDesign, save, diff, handleSelectRevision };
};
