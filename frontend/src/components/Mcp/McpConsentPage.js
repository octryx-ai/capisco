import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { Plug, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/**
 * The browser step of the MCP sign-in (OAuth authorization endpoint): an MCP client opens it and after "Allow" the
 * browser returns to the client's local address with a one-time code. The server re-checks everything on the decision;
 * this page only shows what is allowed.
 */
// r: the id of the request the MCP host parked (normal case); the full parameters are still accepted (older servers).
const PARAMS = ['r', 'client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'resource', 'state', 'scope'];

const McpConsentPage = () => {
  const { t } = useTranslation();
  const { getApiHeaders, getBackendUrl } = useAuth();
  const [request] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return Object.fromEntries(PARAMS.filter((k) => q.get(k)).map((k) => [k, q.get(k)]));
  });
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(request).toString();
    axios.get(`${getBackendUrl()}/api/oauth/authorize/check?${q}`, { headers: getApiHeaders(false), withCredentials: true })
      .then((r) => setInfo(r.data))
      .catch((e) => setError(e?.response?.data?.error_description || t('mcp.consent.invalid', 'This sign-in request is not valid.')));
  }, [request, getApiHeaders, getBackendUrl, t]);

  const decide = async (approve) => {
    setBusy(true);
    try {
      const r = await axios.post(`${getBackendUrl()}/api/oauth/authorize/decision`, { ...request, approve: String(approve) },
        { headers: getApiHeaders(), withCredentials: true });
      window.location.assign(r.data.redirect);
    } catch (e) {
      setError(e?.response?.data?.error_description || t('mcp.consent.failed', 'The decision could not be sent.'));
      setBusy(false);
    }
  };

  return (
    // Its own scroll area: inside an embedding frame the page body does not scroll, and the buttons must stay reachable.
    <div className="fixed inset-0 overflow-y-auto bg-gray-50 p-4 dark:bg-gray-900">
      <div className="card mx-auto mt-6 w-full max-w-md p-6">
        <h1 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-100">
          <Plug size={20} /> {info?.instance
            ? t('mcp.consent.titleInstance', 'Allow access to Capisco {{instance}}', { instance: info.instance })
            : t('mcp.consent.title', 'Allow access to Capisco')}
        </h1>
        {error && <p className="mt-4 text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>}
        {!error && !info && <p className="mt-4 text-sm text-gray-500">{t('mcp.consent.checking', 'Checking the request…')}</p>}
        {!error && info && (
          <>
            <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">
              {t('mcp.consent.intro', '{{client}} on {{host}} wants to work in Capisco as {{user}}.',
                { client: info.clientName, host: info.redirectHost, user: info.user })}
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
              <li>{t('mcp.consent.read', 'Read pages, data sets, workflows, lists and translations')}</li>
              <li>{t('mcp.consent.test', 'Run queries and page checks')}</li>
              <li>{t('mcp.consent.build', 'Create and change drafts; publish and delete only after you confirm in the chat')}</li>
            </ul>
            <p className="mt-3 flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400">
              <ShieldCheck size={14} className="mt-0.5 shrink-0" />
              {t('mcp.consent.rights', 'It acts with your rights. You can end the access at any time in your profile.')}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => decide(false)}>
                {t('mcp.consent.deny', 'Deny')}
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide(true)}>
                {t('mcp.consent.allow', 'Allow')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default McpConsentPage;
