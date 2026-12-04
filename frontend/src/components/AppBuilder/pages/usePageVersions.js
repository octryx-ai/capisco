import { useState } from 'react';
import axios from 'axios';
import { internalVersion } from './pageVersionNumbers';

const NO_DIFF = { from: null, to: null, yaml: null };

// Version history of one page: load, activate a published version and fetch a diff between two.
export const usePageVersions = ({ getBackendUrl, getApiHeaders, pages, loadPages, setError, t }) => {
  const [versionsModalFor, setVersionsModalFor] = useState(null); // page object
  const [versions, setVersions] = useState([]);
  const [showAllVersions, setShowAllVersions] = useState(false);
  const [diffSel, setDiffSel] = useState(NO_DIFF);

  const openVersions = async (page) => {
    try {
      const res = await axios.get(`${getBackendUrl()}/api/appbuilder/v2/pages/${page.id}/versions`, { headers: getApiHeaders() });
      setVersions(res.data || []);
      setVersionsModalFor(page);
      setShowAllVersions(false);
      setDiffSel(NO_DIFF);
    } catch (e) { setError(`${t('builder.loadVersionsFailed', { defaultValue: 'Loading versions failed' })}: ${e.response?.data || e.message}`); }
  };

  const closeVersions = () => { setVersionsModalFor(null); setVersions([]); setDiffSel(NO_DIFF); };

  const activateVersion = async (pageId, versionId) => {
    try {
      await axios.post(`${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/activate/${internalVersion(versionId)}`, null, { headers: getApiHeaders() });
      const page = pages.find((p) => p.id === pageId) || versionsModalFor;
      await loadPages();
      await openVersions(page);
    } catch (e) { setError(`${t('builder.activateFailed', { defaultValue: 'Activating failed' })}: ${e.response?.data || e.message}`); }
  };

  const fetchDiff = async (pageId, fromId, toId) => {
    try {
      const res = await axios.get(
        `${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/diff?from=${internalVersion(fromId)}&to=${internalVersion(toId)}`,
        { headers: getApiHeaders() }
      );
      setDiffSel(prev => ({ ...prev, yaml: res.data }));
    } catch (e) { setError(`${t('builder.diffFailed', { defaultValue: 'Loading the diff failed' })}: ${e.response?.data || e.message}`); }
  };

  // Up to two versions can be ticked; a third tick starts a new pair.
  const toggleDiffVersion = (versionId, checked) => {
    setDiffSel(prev => {
      let from = prev.from, to = prev.to;
      if (checked) {
        if (!from) from = versionId; else if (!to) to = versionId; else { from = versionId; to = null; }
      } else {
        if (from === versionId) from = null; if (to === versionId) to = null;
      }
      return { ...prev, from, to, yaml: (from && to) ? prev.yaml : null };
    });
  };

  return {
    versionsModalFor, versions, showAllVersions, setShowAllVersions, diffSel,
    openVersions, closeVersions, activateVersion, fetchDiff, toggleDiffVersion
  };
};
