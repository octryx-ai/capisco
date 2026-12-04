import React, { useEffect, useState } from 'react';
import { cachedGet } from '../../utils/apiCache';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';

/**
 * Embedded view for EXTERNAL applications: the target URL runs in an iframe inside the layout instead of a new tab. A
 * refused embedding cannot be detected cross-origin, so the header always offers "open in a new tab".
 */
const ExternalAppView = () => {
  const { appId } = useParams();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [app, setApp] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const payload = await cachedGet(`${getBackendUrl()}/api/applications/mine`, getApiHeaders());
        const apps = Array.isArray(payload) ? payload : [];
        const found = apps.find((a) => String(a.id) === String(appId));
        if (!cancelled) {
          if (found && found.type === 'EXTERNAL' && found.externalUrl) {
            setApp(found);
            // Remember the app context, so the sidebar shows the app header
            sessionStorage.setItem('currentAppId', String(found.id));
          } else {
            setError(translate('externalApp.notFound', 'This application is not available.'));
          }
        }
      } catch (e) {
        if (!cancelled) setError(translate('externalApp.loadError', 'The application could not be loaded.'));
      }
    };
    load();
    return () => { cancelled = true; };
  }, [appId, getBackendUrl, getApiHeaders, translate]);

  if (error) {
    return <div className="p-8 text-sm text-gray-600 dark:text-gray-300">{error}</div>;
  }
  if (!app) {
    return <div className="p-8 text-sm text-gray-500 dark:text-gray-400">{translate('externalApp.loading', 'Loading application...')}</div>;
  }

  return (
    <div className="flex flex-col h-full min-h-0" style={{ height: 'calc(100vh - 64px)' }}>
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{app.name}</div>
        <a
          href={app.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300 hover:underline shrink-0"
        >
          <ExternalLink size={14} />
          {translate('externalApp.openNewTab', 'Open in new tab')}
        </a>
      </div>
      <iframe
        src={app.externalUrl}
        title={app.name}
        className="flex-1 w-full border-0 bg-white"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export default ExternalAppView;
