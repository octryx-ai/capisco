import WorkspaceRecentPages from './WorkspaceRecentPages';
import WorkspaceApplications from './WorkspaceApplications';
import WorkspacePlatformTools from './WorkspacePlatformTools';
import { useAssistant } from '../../assistant/AssistantState';
import { assistantApplications } from '../../assistant/navigation';
import React, { useEffect, useState, useMemo } from 'react';
import { cachedGet } from '../../utils/apiCache';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import axios from 'axios';
import { ChevronRight, Search, EyeOff, Command, Settings2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { applicationName, applicationDescription } from '../../utils/applicationText';
import { applicationAreas } from './applicationAreas';
import { readRecent, RECENT_EVENT } from '../Layout/recent';
import { detectEnvironment } from '../Layout/environment';
import { WorkspaceTile } from '../Layout/WorkspaceSwitcher';
import { menuLabel } from '../Layout/menuText';
import { workspaceStartPath, workspaceText } from '../../hooks/useWorkspaces';

const flattenSectionItems = (nodes, out = []) => {
  (nodes || []).forEach(node => {
    if (!node || node.visible === false) return;
    if (node.path && node.path !== '/' && !node.external) out.push(node);
    flattenSectionItems(node.children, out);
  });
  return out;
};

/*
 * The active workspace's start page: header, a strip of real numbers that lead somewhere, "Needs attention" (open
 * approvals; disabled applications for admins), and the applications as a dense table with recent pages beside it. The
 * Administration workspace adds the platform tools (/api/menu).
 */
const StartPage = () => {
  const assistant = useAssistant();
  const { user, getApiHeaders, getBackendUrl, hasRole } = useAuth();
  const isAdmin = hasRole('ADMIN');
  const { setActiveMenu, openSearch, workspace } = useOutletContext();
  const { translate } = useDynamicTranslation();
  const navigate = useNavigate();
  const [applicationRecords, setApplications] = useState([]);
  const allApplications = useMemo(
    () => assistantApplications(applicationRecords, assistant, user?.roles || []),
    [applicationRecords, assistant?.visible, user?.roles]
  );
  const [platformMenu, setPlatformMenu] = useState([]);
  const [activeToolSection, setActiveToolSection] = useState(null);
  const [hiddenApplications, setHiddenApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [recent, setRecent] = useState(() => readRecent(user?.username));
  const environment = detectEnvironment();

  const active = workspace?.active || null;
  const otherWorkspaces = (workspace?.workspaces || []).filter(ws => !active || ws.key !== active.key);

  useEffect(() => {
    setActiveMenu('');
    sessionStorage.removeItem('currentAppId');
  }, [setActiveMenu]);

  useEffect(() => {
    const refresh = () => setRecent(readRecent(user?.username));
    refresh();
    window.addEventListener(RECENT_EVENT, refresh);
    return () => window.removeEventListener(RECENT_EVENT, refresh);
  }, [user?.username]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const backendUrl = getBackendUrl();
      const headers = getApiHeaders();

      const [appsRes, menuRes] = await Promise.allSettled([
        cachedGet(`${backendUrl}/api/applications/mine`, headers),
        cachedGet(`${backendUrl}/api/menu`, headers)
      ]);

      if (!cancelled) {
        if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value)) setApplications(appsRes.value);
        if (menuRes.status === 'fulfilled' && Array.isArray(menuRes.value)) setPlatformMenu(menuRes.value);
      }

      if (isAdmin) {
        try {
          const all = await axios.get(`${backendUrl}/api/applications`, { headers });
          if (!cancelled) setHiddenApplications((Array.isArray(all.data) ? all.data : []).filter(app => app.active === false));
        } catch {
          if (!cancelled) setHiddenApplications([]);
        }
      }

      if (!cancelled) setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [getBackendUrl, getApiHeaders, isAdmin]);

  // The workspace's applications in its order, with the full records (menus).
  const applications = useMemo(() => {
    if (!active) return allApplications;
    const byId = new Map(allApplications.map(app => [String(app.id), app]));
    return active.applications.map(app => byId.get(String(app.id)) || app);
  }, [active, allApplications]);
  const appIds = useMemo(() => new Set(applications.map(app => String(app.id))), [applications]);

  const openApplication = app => {
    sessionStorage.setItem('currentAppId', String(app.id));
    if (app.type === 'EXTERNAL' && app.externalUrl) {
      navigate(`/external-app/${app.id}`);
      return;
    }
    navigate(app.startPath || '/');
  };

  const openArea = (app, area) => {
    sessionStorage.setItem('currentAppId', String(app.id));
    navigate(area.path);
  };

  const openTool = path => {
    sessionStorage.removeItem('currentAppId');
    navigate(path);
  };

  const switchTo = ws => {
    workspace?.setActive(ws.key);
    const start = workspaceStartPath(ws);
    if (start !== '/') {
      sessionStorage.removeItem('currentAppId');
      navigate(start);
      return;
    }
    window.scrollTo?.(0, 0);
  };

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter(app => {
      const areas = applicationAreas(app.menu)
        .map(a => a.title)
        .join(' ');
      return `${applicationName(translate, app)} ${applicationDescription(translate, app) || ''} ${areas}`.toLowerCase().includes(q);
    });
  }, [applications, filter, translate]);

  // Last visit per application and the recent pages of THIS workspace.
  const workspaceRecent = useMemo(
    () => recent.filter(entry => (entry.appId == null ? Boolean(active?.builtIn) : appIds.has(String(entry.appId)))),
    [recent, appIds, active?.builtIn]
  );
  const lastOpened = useMemo(() => {
    const map = new Map();
    recent.forEach(entry => {
      if (entry.appId == null) return;
      const key = String(entry.appId);
      if (!map.has(key) || map.get(key) < entry.at) map.set(key, entry.at);
    });
    return map;
  }, [recent]);

  const areaCount = useMemo(
    () => applications.reduce((sum, app) => sum + (app.type === 'EXTERNAL' ? 0 : applicationAreas(app.menu).length), 0),
    [applications]
  );

  // Platform tools only in the Administration workspace — read directly from the
  // unified Platform application menu (single source of truth).
  const showPlatform = !active || Boolean(active.builtIn);
  const platformApp = useMemo(() => allApplications.find(app => app.name === 'Platform') || null, [allApplications]);
  const platformSections = useMemo(() => {
    if (!showPlatform) return [];
    const sourceMenu = platformApp?.menu && platformApp.menu.length > 0 ? platformApp.menu : platformMenu;
    const topSections = (sourceMenu || []).filter(item => item && item.type === 'section' && item.visible !== false && !item.parentId);
    const q = filter.trim().toLowerCase();
    return topSections
      .map(section => {
        const items = flattenSectionItems(section.children).filter(item => {
          if (!q) return true;
          const title = menuLabel(translate, item);
          return `${title} ${item.path}`.toLowerCase().includes(q);
        });
        return { id: section.id, title: menuLabel(translate, section), items };
      })
      .filter(s => s.items.length > 0);
  }, [showPlatform, platformApp, platformMenu, filter, translate]);

  const effectiveToolSection = useMemo(() => {
    if (filter.trim()) return 'all';
    if (activeToolSection && platformSections.some(s => s.id === activeToolSection)) return activeToolSection;
    return null;
  }, [activeToolSection, platformSections, filter]);

  const roles = Array.isArray(user?.roles) ? user.roles.map(r => (typeof r === 'string' ? r : r?.name)).filter(Boolean) : [];
  const displayName = user?.firstName ? `${user.firstName}${user.lastName ? ` ${user.lastName}` : ''}` : user?.name || user?.username || '';

  const attention = [];
  if (isAdmin && (active?.builtIn || !active) && hiddenApplications.length > 0) {
    attention.push({
      id: 'hidden',
      icon: <EyeOff size={16} />,
      to: '/applications-management',
      title: translate('start.hiddenApplications', 'Hidden applications ({count})', { count: hiddenApplications.length }),
      meta: hiddenApplications.map(app => applicationName(translate, app)).join(', '),
      action: translate('start.manageApplications', 'Manage applications')
    });
  }

  const loadingWorkspace = (workspace?.loading ?? false) || (loading && applications.length === 0);
  const firstApp = applications[0];
  const title = active ? workspaceText(translate, active, 'name') : translate('start.title', 'Capisco');
  const activeDescription = workspaceText(translate, active, 'description');

  return (
    <div className="cs-home">
      <header className="cs-home-head">
        <div className="cs-ws-head">
          {active && <WorkspaceTile workspace={active} size={36} />}
          <div>
            <div className="cs-eyebrow">
              <span>{translate('shell.workspace', 'Workspace')}</span>
              <span aria-hidden="true">·</span>
              <span>{environment.label}</span>
            </div>
            <h1>{title}</h1>
            <p>
              {activeDescription && (
                <>
                  {activeDescription}
                  {' · '}
                </>
              )}
              {translate('shell.workspaceAppCount', '{count} applications', { count: applications.length })}
              {' · '}
              {translate('start.signedInAs', 'Signed in as {name}', { name: displayName })}
            </p>
          </div>
        </div>

        <div className="cs-home-controls">
          <label className="cs-filter">
            <Search size={14} />
            <input
              value={filter}
              onChange={e => setFilter(e.target.value)}
              placeholder={translate('start.filterWorkspace', 'Filter applications…')}
              aria-label={translate('start.filter', 'Filter applications')}
            />
          </label>
          {openSearch && (
            <button type="button" className="cs-home-cmd" onClick={openSearch} title={translate('shell.search', 'Search applications and pages')}>
              <Command size={13} />
              <span>{translate('shell.commandSearch', 'Quick jump')}</span>
              <kbd className="cs-kbd">/</kbd>
            </button>
          )}
          {isAdmin && active && workspace?.source === 'api' && !active.virtual && !active.builtIn && (
            <Link to={`/workspaces?edit=${encodeURIComponent(active.key)}`} className="cs-home-cmd">
              <Settings2 size={13} />
              <span>{translate('start.workspaceSettings', 'Workspace settings')}</span>
            </Link>
          )}
          {firstApp && (
            <button type="button" className="cs-home-cmd is-primary" onClick={() => openApplication(firstApp)}>
              {translate('start.openApp', 'Open {name}', { name: applicationName(translate, firstApp) })}
            </button>
          )}
        </div>
      </header>

      <div className="cs-ws-kpis">
        <div className="cs-ws-kpi">
          <span>{translate('start.kpiApplications', 'Applications')}</span>
          <strong>{loadingWorkspace ? '–' : applications.length}</strong>
          <small>{translate('start.kpiInWorkspace', 'in this workspace')}</small>
        </div>
        <div className="cs-ws-kpi">
          <span>{translate('start.kpiAreas', 'Areas')}</span>
          <strong>{loadingWorkspace ? '–' : areaCount}</strong>
          <small>{translate('start.kpiAreasHint', 'directly reachable below')}</small>
        </div>
        <div className="cs-ws-kpi">
          <span>{translate('start.kpiRecent', 'Recently opened')}</span>
          <strong>{workspaceRecent.length}</strong>
          <small>{translate('start.kpiRecentHint', 'pages in this workspace')}</small>
        </div>
      </div>

      <div className="cs-home-grid">
        <div className="cs-home-primary">
          <section className="cs-panel cs-ws-attention" aria-labelledby="cs-attention-label">
            <h2 id="cs-attention-label">
              <span className="cs-panel-title">{translate('start.needsAttention', 'Needs attention')}</span>
              <small>{translate('start.attentionCount', '{count} items', { count: attention.length })}</small>
            </h2>
            {attention.length > 0 ? (
              <ul>
                {attention.map(item => (
                  <li key={item.id}>
                    <Link to={item.to} className="cs-ws-attn-row">
                      {item.icon}
                      <span className="cs-row-main">
                        <strong>{item.title}</strong>
                        <em>{item.meta}</em>
                      </span>
                      <span className="cs-ws-attn-action">
                        {item.action}
                        <ChevronRight size={13} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cs-empty cs-ws-calm">
                <CheckCircle2 size={14} />
                {translate('start.nothingWaiting', 'Nothing is waiting for you in this workspace.')}
              </p>
            )}
          </section>

          <WorkspaceApplications
            translate={translate}
            filter={filter}
            visible={visible}
            applications={applications}
            loadingWorkspace={loadingWorkspace}
            lastOpened={lastOpened}
            openApplication={openApplication}
            openArea={openArea}
            platformSections={platformSections}
          />

          {platformSections.length > 0 && (
            <WorkspacePlatformTools
              translate={translate}
              platformSections={platformSections}
              effectiveToolSection={effectiveToolSection}
              setActiveToolSection={setActiveToolSection}
              openTool={openTool}
            />
          )}
        </div>

        <aside className="cs-home-aside">
          <WorkspaceRecentPages translate={translate} workspaceRecent={workspaceRecent} />

          {otherWorkspaces.length > 0 && (
            <div className="cs-panel">
              <h2>{translate('start.otherWorkspaces', 'Other workspaces')}</h2>
              <ul>
                {otherWorkspaces.map(ws => (
                  <li key={ws.key}>
                    <button type="button" className="cs-row cs-ws-other" onClick={() => switchTo(ws)}>
                      <WorkspaceTile workspace={ws} />
                      <span className="cs-row-main">
                        <strong>{workspaceText(translate, ws, 'name')}</strong>
                        <em>
                          {ws.builtIn
                            ? translate('start.adminsOnly', 'Admins only')
                            : translate('shell.workspaceAppCount', '{count} applications', { count: ws.applications.length })}
                        </em>
                      </span>
                      <ChevronRight size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="cs-panel">
            <h2>{translate('start.session', 'Session')}</h2>
            <dl className="cs-kv">
              <dt>{translate('start.user', 'User')}</dt>
              <dd title={user?.username}>{user?.username || '–'}</dd>
              <dt>{translate('start.roles', 'Roles')}</dt>
              <dd title={roles.join(', ')}>{roles.join(', ') || '–'}</dd>
              <dt>{translate('shell.environment', 'Installation')}</dt>
              <dd>{environment.label}</dd>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default StartPage;
