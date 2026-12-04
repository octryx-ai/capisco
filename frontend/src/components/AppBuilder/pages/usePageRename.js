import { useState } from 'react';
import axios from 'axios';

// Inline rename of one page row: display name, address slug and stages.
export const usePageRename = ({ getBackendUrl, getApiHeaders, loadPages, setError, t }) => {
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  // Technical name for the address; empty = derived from the display name
  const [renameSlug, setRenameSlug] = useState('');
  // Stages the page exists on (APP_STAGE), e.g. "non-prod"; empty = everywhere
  const [renameStages, setRenameStages] = useState('');

  const startRename = (p) => { setRenamingId(p.id); setRenameValue(p.name || ''); setRenameSlug(p.slug || ''); setRenameStages(p.stages || ''); };
  const cancelRename = () => { setRenamingId(null); setRenameValue(''); setRenameSlug(''); };
  const saveRename = async (id) => {
    try {
      // Always send the slug: empty means "derive from the name again"
      await axios.put(`${getBackendUrl()}/api/appbuilder/v2/pages/${id}`,
        { name: renameValue, slug: renameSlug, stages: renameStages.trim() }, { headers: getApiHeaders() });
      loadPages();
    }
    catch (e) { setError(`${t('builder.renameFailed', { defaultValue: 'Renaming failed' })}: ${e.response?.data || e.message}`); }
    finally { setRenamingId(null); setRenameValue(''); setRenameSlug(''); }
  };

  return {
    renamingId, renameValue, setRenameValue, renameSlug, setRenameSlug, renameStages, setRenameStages,
    startRename, cancelRename, saveRename
  };
};
