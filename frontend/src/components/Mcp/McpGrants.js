import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { Plug } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/** The user's MCP sign-ins (one per consent) - shown in the profile, each can be ended at once. */
const McpGrants = () => {
  const { t, i18n } = useTranslation();
  const { getApiHeaders, getBackendUrl } = useAuth();
  const [grants, setGrants] = useState(null);

  const load = useCallback(() => {
    axios.get(`${getBackendUrl()}/api/oauth/grants`, { headers: getApiHeaders(false), withCredentials: true })
      .then((r) => setGrants(Array.isArray(r.data) ? r.data : []))
      .catch(() => setGrants([]));
  }, [getApiHeaders, getBackendUrl]);

  useEffect(() => { load(); }, [load]);

  const end = async (familyId) => {
    await axios.delete(`${getBackendUrl()}/api/oauth/grants/${encodeURIComponent(familyId)}`,
      { headers: getApiHeaders(false), withCredentials: true }).catch(() => undefined);
    load();
  };

  if (!grants || grants.length === 0) return null;
  const when = (v) => (v ? new Date(v).toLocaleString(i18n.language) : '–');
  return (
    <div className="card mt-4 p-5" data-testid="profile-mcp">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
        <Plug size={16} className="text-gray-500 dark:text-gray-400" />
        {t('mcp.grants.title', 'MCP access')}
      </h2>
      <ul className="mt-2 divide-y divide-gray-100 text-sm dark:divide-gray-700">
        {grants.map((g) => (
          <li key={g.familyId} className="flex items-center justify-between gap-3 py-2">
            <span className="text-gray-700 dark:text-gray-300">
              {g.clientName} · {t('mcp.grants.since', 'since {{date}}', { date: when(g.createdAt) })}
              {' · '}{t('mcp.grants.lastUsed', 'last used {{date}}', { date: when(g.lastUsedAt) })}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => end(g.familyId)}>
              {t('mcp.grants.end', 'End access')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default McpGrants;
