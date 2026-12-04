import { useTranslation } from 'react-i18next';
import { useConfirm } from '../../context/ConfirmContext';
import { useAppBuilderStore } from '../store';
import { showNotification } from '../utils';
import type { Revision } from '../types';

interface RevisionRestoreOptions {
  pageId?: string;
  apiConfig: { backendUrl: string; headers: any };
  user: any;
  fetchDesign: (pid?: string) => Promise<void>;
  fetchRevisions: (pid: string) => Promise<void>;
}

/** Rollback: restores the chosen revision on the server as a new draft (history stays complete), then reloads. */
export const useRevisionRestore = ({ pageId, apiConfig, user, fetchDesign, fetchRevisions }: RevisionRestoreOptions) => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const currentRevisionId = useAppBuilderStore((state) => state.currentRevisionId);
  const setCurrentRevision = useAppBuilderStore((state) => state.setCurrentRevision);
  const setRevisionOpen = useAppBuilderStore((state) => state.setRevisionDropdownOpen);

  return async (revision: Revision) => {
    setRevisionOpen(false);
    if (!pageId || currentRevisionId === revision.id) {
      setCurrentRevision(revision.id);
      return;
    }
    // No window.confirm: embedded views suppress it silently and the click would seem to do nothing.
    const confirmed = await confirm({
      message: t('builder.restoreRevisionConfirm', {
        defaultValue: 'Restore version {{id}}? The current state is not lost - it stays in the history as its own version.',
        id: revision.id
      }),
      danger: false
    });
    if (!confirmed) return;
    try {
      const [major, minor] = String(revision.id).split('.').map(Number);
      const axios = (await import('axios')).default;
      const author = encodeURIComponent(user?.username || 'system');
      await axios.post(
        `${apiConfig.backendUrl}/api/appbuilder/v2/pages/${pageId}/restore/${major}/${minor}?author=${author}`,
        {},
        { headers: apiConfig.headers, withCredentials: true }
      );
      await fetchDesign(pageId);
      await fetchRevisions(pageId);
      showNotification(t('editor.versionRestored', { defaultValue: 'Version {{id}} restored', id: revision.id }), 'success');
    } catch (e) {
      showNotification(t('editor.restoreFailed', { defaultValue: 'Restoring failed' }), 'error');
    }
  };
};
