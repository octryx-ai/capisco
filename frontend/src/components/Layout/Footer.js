import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Pencil } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { detectEnvironment } from './environment';
import { useOptionalNavigate } from '../../appbuilder/hooks/useOptionalNavigate';

/* The status bar shows installation, backend health, signed-in roles and UTC time. It checks the authenticated endpoint once a minute while visible. */
const POLL_MS = 60000;

const useBackendHealth = () => {
  const { getBackendUrl, getApiHeaders, user } = useAuth();
  const [health, setHealth] = useState({ state: 'checking', ms: null });
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const check = async event => {
      // Re-checks wait for a visible tab; the first one always runs.
      if (event && document.visibilityState === 'hidden') return;
      const started = performance.now();
      try {
        await axios.get(`${getBackendUrl()}/api/auth/me`, { headers: getApiHeaders(), timeout: 10000 });
        if (active) setHealth({ state: 'ok', ms: Math.round(performance.now() - started) });
      } catch (error) {
        // A 401/403 still proves the backend answered; only no answer is "down".
        const answered = Boolean(error?.response);
        if (active) setHealth({ state: answered ? 'ok' : 'down', ms: answered ? Math.round(performance.now() - started) : null });
      }
    };
    check();
    const timer = setInterval(() => check(true), POLL_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [user, getBackendUrl, getApiHeaders]);
  return health;
};

const useUtcClock = () => {
  const format = () => new Date().toISOString().slice(11, 16);
  const [now, setNow] = useState(format);
  useEffect(() => {
    const timer = setInterval(() => setNow(format()), 15000);
    return () => clearInterval(timer);
  }, []);
  return now;
};

const useEditablePage = () => {
  const readTop = () => {
    const stack = window.__capiscoEditablePages;
    return Array.isArray(stack) && stack.length > 0 ? stack[stack.length - 1] : null;
  };
  const [target, setTarget] = useState(readTop);
  useEffect(() => {
    const sync = () => setTarget(readTop());
    sync();
    window.addEventListener('capisco-editable-page-changed', sync);
    return () => window.removeEventListener('capisco-editable-page-changed', sync);
  }, []);
  return target;
};

const Footer = ({ user }) => {
  const { translate } = useDynamicTranslation();
  const navigate = useOptionalNavigate();
  const environment = detectEnvironment();
  const health = useBackendHealth();
  const utc = useUtcClock();
  const editablePage = useEditablePage();
  const roles = Array.isArray(user?.roles) ? user.roles.map(r => (typeof r === 'string' ? r : r?.name)).filter(Boolean) : [];
  const healthText =
    health.state === 'ok'
      ? translate('shell.backendOk', 'Backend {ms} ms', { ms: health.ms ?? '–' })
      : health.state === 'down'
        ? translate('shell.backendDown', 'Backend unreachable')
        : translate('shell.backendChecking', 'Checking backend…');

  return (
    <footer className="cs-status" role="contentinfo">
      <span>
        <span className="cs-dot" data-state={environment.id === 'prod' ? 'down' : environment.id === 'nonprod' ? 'checking' : 'ok'} />
        {environment.label}
      </span>
      <span title={translate('shell.backendHealth', 'Backend health, checked every minute')}>
        <span className="cs-dot" data-state={health.state} />
        {healthText}
      </span>
      <span className="cs-grow" />
      {user && (
        <span className="cs-hide-sm">
          <b>{user.username || user.name}</b>
          {roles.length > 0 && <>· {roles.join(', ')}</>}
        </span>
      )}
      <span>{utc} UTC</span>
      {editablePage && (
        <button
          type="button"
          className="cs-status-action apb-view-edit"
          title={editablePage.title || translate('editor.editInAppBuilder', 'Edit this page in the App Builder')}
          onClick={() => navigate(`/appbuilder/${editablePage.pageId}/edit`)}
        >
          <Pencil size={11} aria-hidden="true" />
          <span>{editablePage.label || translate('editor.editPage', 'Edit page')}</span>
        </button>
      )}
    </footer>
  );
};

export default Footer;
