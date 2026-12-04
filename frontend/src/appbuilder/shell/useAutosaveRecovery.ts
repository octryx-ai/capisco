import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { showNotification } from '../utils';
import { applyLayoutDocument } from './applyLayoutDocument';
import { RecoveryCandidate, removeAutosave, writeAutosave } from './autosaveBackup';

const AUTOSAVE_DELAY_MS = 12000;

/**
 * Local crash protection: backs up the unsaved layout every 12s while dirty and guards leaving the page.
 * Offers a found backup as a recovery candidate that can be restored or dismissed.
 */
export const useAutosaveRecovery = ({
  pageId,
  savedSnapshotJson,
  currentLayoutSnapshot,
  currentRevisionId,
}: {
  pageId?: string;
  savedSnapshotJson: string | null;
  currentLayoutSnapshot: string;
  currentRevisionId: string | null | undefined;
}) => {
  const { t } = useTranslation();
  const [recoveryCandidate, setRecoveryCandidate] = useState<RecoveryCandidate | null>(null);
  const isDirty = Boolean(savedSnapshotJson !== null && currentLayoutSnapshot !== savedSnapshotJson);

  useEffect(() => {
    if (!isDirty) {
      // Clear the backup as soon as the page is back to a clean saved state.
      if (savedSnapshotJson !== null && !recoveryCandidate) {
        removeAutosave(pageId);
      }
      return undefined;
    }
    const timer = window.setTimeout(() => {
      writeAutosave(pageId, {
        baseSnapshot: savedSnapshotJson,
        baseRevisionId: currentRevisionId ?? null,
        layoutJson: currentLayoutSnapshot,
      });
    }, AUTOSAVE_DELAY_MS);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [isDirty, currentLayoutSnapshot, savedSnapshotJson, currentRevisionId, recoveryCandidate, pageId]);

  const handleRestoreRecovery = useCallback(() => {
    if (!recoveryCandidate) return;
    try {
      applyLayoutDocument(JSON.parse(recoveryCandidate.layoutJson));
      setRecoveryCandidate(null);
      showNotification(t('editor.recoveryRestored', { defaultValue: 'Recovered local auto-saved draft.' }), 'success');
    } catch {
      setRecoveryCandidate(null);
    }
  }, [recoveryCandidate, t]);

  const handleDismissRecovery = useCallback(() => {
    setRecoveryCandidate(null);
    removeAutosave(pageId);
  }, [pageId]);

  return { recoveryCandidate, setRecoveryCandidate, handleRestoreRecovery, handleDismissRecovery };
};
