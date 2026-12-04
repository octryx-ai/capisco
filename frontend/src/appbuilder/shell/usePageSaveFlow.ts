import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { shallow } from 'zustand/shallow';
import { useAppBuilderStore } from '../store';
import { showNotification } from '../utils';
import { removeAutosave } from './autosaveBackup';
import type { RecoveryCandidate } from './autosaveBackup';

interface SaveFlowOptions {
  pageId?: string;
  apiConfig: { backendUrl: string; headers: any };
  user: any;
  dirty: boolean;
  markSaved: (json?: string) => void;
  setSavedSnapshotJson: (json: string) => void;
  setRecoveryCandidate: (candidate: RecoveryCandidate | null) => void;
}

const localDraftKey = 'appbuilder-page-default';

/** Save (with author/comment dialog) and publish of the page layout, plus the Ctrl/Cmd+S shortcut. */
export const usePageSaveFlow = ({ pageId, apiConfig, user, dirty, markSaved, setSavedSnapshotJson, setRecoveryCandidate }: SaveFlowOptions) => {
  const { t } = useTranslation();
  const [publishAfterSave, setPublishAfterSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const store = useAppBuilderStore(
    state => ({
      settings: state.settings,
      savePageLayoutDraft: state.savePageLayoutDraft,
      publishPageLayoutVersion: state.publishPageLayoutVersion,
      pushHistorySnapshot: state.pushHistorySnapshot,
      setCurrentRevision: state.setCurrentRevision,
      saveDialog: state.saveDialog,
      openSaveDialog: state.openSaveDialog,
      closeSaveDialog: state.closeSaveDialog,
      updateSaveDialog: state.updateSaveDialog,
      setLoading: state.setLoading,
      setError: state.setError
    }),
    shallow
  );
  const { settings, saveDialog, updateSaveDialog } = store;
  const saveAuthor = saveDialog.author;
  const saveComment = saveDialog.comment;
  const setPageLoading = (value: boolean) => store.setLoading('page', value);
  const setPageError = (message: string | null) => store.setError('page', message);
  const setSaveAuthor = (author: string) => updateSaveDialog({ author });
  const setSaveComment = useCallback((comment: string) => updateSaveDialog({ comment }), [updateSaveDialog]);

  const saveLocalDraft = (layoutJson: string) => {
    localStorage.setItem(localDraftKey, JSON.stringify({ layoutJson, settings }));
  };

  const publishNow = async () => {
    if (!pageId) {
      showNotification(t('editor.noPageIdToPublish', { defaultValue: 'No page id to publish' }), 'error');
      return;
    }
    try {
      setPageLoading(true);
      setPageError(null);
      const response = await store.publishPageLayoutVersion({
        backendUrl: apiConfig.backendUrl,
        headers: apiConfig.headers,
        pageId,
        author: user?.username || 'system'
      });
      if (response?.success) {
        showNotification(
          t('pageBar.publishedNow', { defaultValue: 'Published as version {{version}} - everyone sees it now.', version: response.publishedVersion }),
          'success'
        );
      } else {
        showNotification(t('editor.publishFailed', { defaultValue: 'Publishing failed' }), 'error');
      }
    } catch (error) {
      console.error('Error publishing page:', error);
      showNotification(t('editor.publishFailed', { defaultValue: 'Publishing failed' }), 'error');
      setPageError(t('editor.publishFailed', { defaultValue: 'Publishing failed' }));
    } finally {
      setPageLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setPageLoading(true);
      setPageError(null);
      console.debug('DEBUG: Saving page with ID:', pageId);
      store.pushHistorySnapshot();
      // The loaded document goes back out as a whole; only containers, queries and settings are replaced.
      const layoutJson = useAppBuilderStore.getState().buildLayoutJson();
      console.debug('DEBUG: Layout JSON to be saved:', layoutJson.substring(0, 100) + '...');
      if (!pageId) {
        console.error('No pageId provided - cannot save to backend');
        showNotification(t('editor.noPageIdDraftSaved', { defaultValue: 'No page id - draft saved locally' }), 'info');
        try {
          saveLocalDraft(layoutJson);
        } catch (storageError) {
          console.error('Error saving draft to localStorage:', storageError);
        }
        setPageLoading(false);
        return;
      }
      // The dialog captures author and comment before the layout is sent.
      store.openSaveDialog();
      (window as any).__pendingLayoutJson = layoutJson;
      if (!saveAuthor) {
        setSaveAuthor(user?.username ? user.username : 'user');
      }
      setPageLoading(false);
    } catch (error) {
      console.error('Error in save process:', error);
      showNotification(t('editor.saveFailed', { defaultValue: 'Saving failed' }), 'error');
      setPageError(t('editor.saveFailed', { defaultValue: 'Saving failed' }));
      setPageLoading(false);
    }
  };

  const markPersisted = (layoutJson: string) => {
    setSavedSnapshotJson(layoutJson);
    setRecoveryCandidate(null);
    removeAutosave(pageId);
  };

  const persistLayout = async (layoutJson: string, meta?: { author?: string; comment?: string }, quiet = false): Promise<boolean> => {
    if (!pageId) {
      try {
        saveLocalDraft(layoutJson);
        showNotification(t('editor.draftSavedLocally', { defaultValue: 'Draft saved locally' }), 'info');
        return true;
      } catch (storageError) {
        console.error('Error saving draft to localStorage:', storageError);
        showNotification(t('editor.localDraftFailed', { defaultValue: 'Saving the local draft failed' }), 'error');
      }
      return false;
    }
    try {
      const response = await store.savePageLayoutDraft({
        backendUrl: apiConfig.backendUrl,
        headers: apiConfig.headers,
        pageId,
        layoutJson,
        meta,
        fallbackKey: `appbuilder-page-${pageId}`
      });
      // The editor now holds what was saved: that draft is the open version.
      if (Number.isInteger(response?.minorVersion)) store.setCurrentRevision(`0.${response.minorVersion}`);
      if (response?.version) markPersisted(layoutJson);
      if (quiet) {
        // "Save and publish": the publish notification says it.
      } else if (response?.version) {
        showNotification(
          t('pageBar.savedDraft', {
            defaultValue: 'Saved as draft {{version}} - readers do not see it yet.',
            version: response.version
          }),
          'success'
        );
      } else {
        markPersisted(layoutJson);
        showNotification(t('editor.designSaved', { defaultValue: 'Design saved' }), 'success');
      }
      return true;
    } catch (error: any) {
      console.error('Error saving design via API:', error);
      // A newer version or a refused structure: say which, the draft stays local.
      const message =
        error?.name === 'PageChangedError'
          ? t('editor.saveConflict', {
              defaultValue: 'Not saved: the page was changed since you loaded it. Your draft is kept locally; reload the page and apply your change again.'
            })
          : error?.response?.data?.error === 'page.invalidLayout'
            ? t('editor.saveInvalidLayout', {
                defaultValue: 'Not saved: the layout is invalid ({{problems}}). Your draft is kept locally.',
                problems: (error.response.data.problems || []).slice(0, 3).join('; ')
              })
            : t('editor.saveFailedDraftKept', { defaultValue: 'Saving failed – draft kept locally' });
      showNotification(message, 'error');
      setPageError(message);
      return false;
    }
  };

  const dismissSaveDialog = () => {
    store.closeSaveDialog();
    setSaveAuthor('');
    setSaveComment('');
    setPublishAfterSave(false);
    (window as any).__pendingLayoutJson = undefined;
  };

  const confirmSave = async () => {
    const payload = (window as any).__pendingLayoutJson as string;
    if (!payload) return;
    const publish = publishAfterSave;
    setSaving(true);
    setPageLoading(true);
    setPageError(null);
    const ok = await persistLayout(
      payload,
      {
        author: user?.username || saveAuthor || 'user',
        comment: saveComment.trim() || ''
      },
      publish
    );
    dismissSaveDialog();
    setPageLoading(false);
    if (ok) {
      markSaved(payload);
      if (publish) await publishNow();
    }
    setSaving(false);
  };

  // "Publish" publishes what is on screen: unsaved changes are saved first, since the server publishes the latest draft.
  const handlePublish = async () => {
    if (dirty) {
      setPublishAfterSave(true);
      await handleSave();
      return;
    }
    await publishNow();
  };

  // Ctrl/Cmd+S saves outside view mode; the browser's "save page" is no use here.
  const saveShortcut = useRef<() => void>(() => {});
  saveShortcut.current = () => {
    void handleSave();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's' || event.shiftKey || event.altKey) return;
      if (useAppBuilderStore.getState().mode === 'preview') return;
      event.preventDefault();
      saveShortcut.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return {
    handleSave,
    handlePublish,
    confirmSave,
    dismissSaveDialog,
    saving,
    publishAfterSave,
    setPublishAfterSave,
    showSaveDialog: saveDialog.isOpen,
    saveAuthor,
    saveComment,
    setSaveComment
  };
};
