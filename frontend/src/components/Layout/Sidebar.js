import { NavItem, TranslatedText } from './SidebarNavItem';
import SidebarMenu from './SidebarMenu';
import useCollapsedSections from './useCollapsedSections';
import { assistantApplications } from '../../assistant/navigation';
import { useAssistant } from '../../assistant/AssistantState';
import { primaryNavigationItems } from '../../appbuilder/utils/primaryNavigation';
import React, { useState, useEffect, useMemo } from 'react';
import { cachedGet } from '../../utils/apiCache';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Users,
  Settings,
  HelpCircle,
  X,
  Building,
  Lock,
  List,
  Shield,
  ShieldCheck,
  ChevronsLeft,
  ChevronsRight,
  Home,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../../appbuilder/utils/textResolve';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { applicationName } from '../../utils/applicationText';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { getDynamicTabs, closeDynamicTab, DYNAMIC_TABS_EVENT } from '../../appbuilder/utils/dynamicTabs';
import { useCurrentLocation, menuContainsPath } from '../../hooks/useCurrentLocation';
import { WorkspaceTile } from './WorkspaceSwitcher';
import { workspaceText } from '../../hooks/useWorkspaces';

/** The navigation rail follows the active workspace and application. */
const Sidebar = ({ sidebarOpen, toggleSidebar, setActiveMenu, user, presentationPreset, primaryNavigation, workspace }) => {
  const assistant = useAssistant();
  const { t } = useTranslation();
  const [menuItems, setMenuItems] = useState([]);
  const [applicationRecords, setApplications] = useState([]);
  const [appsLoaded, setAppsLoaded] = useState(false);
  const applications = useMemo(
    () => assistantApplications(applicationRecords, assistant, user?.roles || []),
    [applicationRecords, assistant?.visible, user?.roles]
  );
  const { isSectionCollapsed, toggleSection } = useCollapsedSections();
  const navigate = useNavigate();
  const location = useLocation();
  const { translate } = useDynamicTranslation();
  const { getApiHeaders, getBackendUrl } = useAuth();

  // Step 1: Load ONLY the user's applications (which carry each app's scoped menu).
  useEffect(() => {
    let active = true;
    const loadApps = async () => {
      const backendUrl = getBackendUrl();
      try {
        const apps = await cachedGet(`${backendUrl}/api/applications/mine`, getApiHeaders());
        if (active) {
          setApplications(Array.isArray(apps) ? apps : []);
          setAppsLoaded(true);
        }
      } catch (error) {
        console.error('Error fetching applications:', error);
        if (active) {
          setApplications([]);
          setAppsLoaded(true);
        }
      }
    };
    loadApps();
    return () => { active = false; };
  }, [user, getBackendUrl, getApiHeaders]);

  // Pages tied to their app only through the menu resolve to the app of the
  // active workspace first.
  const preferredAppIds = useMemo(
    () => (workspace?.active ? new Set(workspace.active.applications.map((app) => String(app.id))) : null),
    [workspace?.active]
  );
  const here = useCurrentLocation({ applications, menuItems, preferredAppIds });
  const currentApp = here.application;
  const isHome = location.pathname === '/' || location.pathname === '';

  // Step 2: ONLY load the global platform menu if we are on a non-home route
  // that is NOT owned by any active application.
  // ... and on the start page of the administration workspace, so the platform
  // menu (items without an application) is reachable from navigation alone.
  const platformHome = isHome && Boolean(workspace?.active?.builtIn);
  const needsPlatformMenu = appsLoaded && !currentApp && (!isHome || platformHome);
  useEffect(() => {
    if (!needsPlatformMenu) return;
    let active = true;
    const loadPlatformMenu = async () => {
      const backendUrl = getBackendUrl();
      try {
        const menu = await cachedGet(`${backendUrl}/api/menu`, getApiHeaders());
        if (active) setMenuItems(Array.isArray(menu) ? menu : []);
      } catch (error) {
        console.error('Error fetching platform menu:', error);
        if (active) setMenuItems([]);
      }
    };
    loadPlatformMenu();
    return () => { active = false; };
  }, [needsPlatformMenu, user, getBackendUrl, getApiHeaders]);

  useEffect(() => {
    if (currentApp) {
      sessionStorage.setItem('currentAppId', String(currentApp.id));
    }
  }, [currentApp]);

  // A deep link into an application of another workspace moves to that workspace.
  const activeWorkspace = workspace?.active || null;
  const { workspaceOfApplication, setActive: setActiveWorkspace } = workspace || {};
  useEffect(() => {
    if (!currentApp || !activeWorkspace || !workspaceOfApplication) return;
    if (activeWorkspace.applications.some((app) => String(app.id) === String(currentApp.id))) return;
    const owner = workspaceOfApplication(currentApp.id);
    if (owner && owner.key !== activeWorkspace.key) setActiveWorkspace(owner.key);
  }, [currentApp, activeWorkspace, workspaceOfApplication, setActiveWorkspace]);

  // The workspace's applications, in the workspace's order; the full records
  // (with menus) come from /api/applications/mine.
  const workspaceApps = useMemo(() => {
    if (!activeWorkspace) return applications;
    const byId = new Map(applications.map((app) => [String(app.id), app]));
    return activeWorkspace.applications.map((app) => byId.get(String(app.id)) || app);
  }, [activeWorkspace, applications]);
  const currentInWorkspace = Boolean(currentApp && workspaceApps.some((app) => String(app.id) === String(currentApp.id)));

  const activePath = here.activePath;

  const [navigationFilters, setNavigationFilters] = useState({});
  useEffect(() => {
    const refresh = () => setNavigationFilters({ ...window.appBuilderPageFilters });
    refresh();
    document.addEventListener('appbuilder-filters-changed', refresh);
    document.addEventListener('appbuilder-filters-reset', refresh);
    return () => {
      document.removeEventListener('appbuilder-filters-changed', refresh);
      document.removeEventListener('appbuilder-filters-reset', refresh);
    };
  }, []);

  const primaryItems = useMemo(() => {
    if (presentationPreset !== 'workbench' || !currentApp) return [];
    return primaryNavigationItems(primaryNavigation, currentApp.menu, navigationFilters).map((item) => ({
      ...item,
      title: resolveI18n(item.translationKey ? `t:${item.translationKey}` : item.title, t, item.title)
    }));
  }, [currentApp, presentationPreset, primaryNavigation, navigationFilters, t]);

  // Workbench preset: the rest of the menu without the entries already shown as
  // primary items, so nothing appears twice and sections left empty drop out.
  const remainingMenu = useMemo(() => {
    if (!primaryItems.length || !currentApp) return currentApp?.menu || [];
    const shown = new Set(primaryItems.map((item) => item.path));
    const prune = (nodes) => (nodes || []).flatMap((node) => {
      if (!node) return [];
      if (node.children && node.children.length) {
        const children = prune(node.children);
        return children.length ? [{ ...node, children }] : [];
      }
      return node.path && shown.has(node.path) ? [] : [node];
    });
    return prune(currentApp.menu);
  }, [primaryItems, currentApp]);

  const isActive = (routePath) => !!routePath && routePath === activePath;

  // Dynamic detail tabs scoped strictly to the active application.
  const [dynamicTabs, setDynamicTabs] = useState(getDynamicTabs);
  useEffect(() => {
    const refresh = () => setDynamicTabs(getDynamicTabs());
    window.addEventListener(DYNAMIC_TABS_EVENT, refresh);
    return () => window.removeEventListener(DYNAMIC_TABS_EVENT, refresh);
  }, []);

  const appDynamicTabs = currentApp
    ? dynamicTabs.filter((tab) => {
        if (String(tab.appId) !== String(currentApp.id)) return false;
        const cleanPath = tab.path.split('?')[0];
        const hasParams = tab.path.includes('?');
        if (hasParams) return true;
        if (menuContainsPath(currentApp.menu, cleanPath)) return false;
        if (tab.pageId != null) {
          const viewerPath = `/appbuilder/${tab.pageId}/view`;
          if (menuContainsPath(currentApp.menu, viewerPath) || currentApp.startPath === viewerPath) return false;
        }
        if (cleanPath === location.pathname && activePath && menuContainsPath(currentApp.menu, activePath)) return false;
        return true;
      })
    : [];

  const handleCloseDynamicTab = (tab) => {
    closeDynamicTab(tab.id);
    if (location.pathname + location.search === tab.path) {
      navigate(currentApp?.startPath || '/');
    }
  };

  const handleMenuClick = (menu) => {
    setActiveMenu(menu);
  };

  const hasVisibleMenu = (items) =>
    Array.isArray(items) && items.some((i) => i.visible && !i.parentId && (i.type === 'section' || i.path));

  const renderMenuItems = (items, options) => (
    <SidebarMenu
      items={items}
      {...options}
      nav={{
        translate, activePath, presentationPreset, sidebarOpen, isSectionCollapsed,
        toggleSection, onMenuClick: handleMenuClick
      }}
    />
  );

  const systemItems = [
    { to: '/users', title: 'Users', key: 'navigation.users', icon: <Users size={15} /> },
    { to: '/groups', title: 'Groups', key: 'navigation.groups', icon: <Users size={15} /> },
    { to: '/roles', title: 'Roles', key: 'navigation.roles', icon: <ShieldCheck size={15} /> },
    { to: '/acl-management', title: 'ACL Management', key: 'navigation.aclManagement', icon: <Shield size={15} /> },
    { to: '/tenants', title: 'Tenants', key: 'navigation.tenants', icon: <Building size={15} /> },
    { to: '/auth-settings', title: 'Authentication', key: 'navigation.authSettings', icon: <Lock size={15} /> },
    { to: '/menu-management', title: 'Menus', key: 'navigation.menus', icon: <List size={15} /> }
  ];

  const collapseLabel = sidebarOpen
    ? translate('shell.collapseNavigation', 'Collapse navigation')
    : translate('shell.expandNavigation', 'Expand navigation');

  const openApp = (app) => {
    sessionStorage.setItem('currentAppId', String(app.id));
    handleMenuClick(app.startPath?.substring(1) || '');
  };

  const appNavigation = currentApp ? (
    <>
      {primaryItems.length > 0 && (
        <ul>
          {primaryItems.map((item) => (
            <NavItem
              key={`primary-${item.id}`}
              icon={item.icon}
              title={item.title}
              to={item.navigationPath || item.path}
              active={isActive(item.path)}
              sidebarOpen={sidebarOpen}
            />
          ))}
        </ul>
      )}
      {presentationPreset === 'workbench' && primaryItems.length ? (
        // Workbench preset: everything stays one step away. The remaining menu is a
        // visible group under the primary items - no extra "More navigation"
        // fold that hid whole sections behind a click.
        remainingMenu.length > 0 && (
          <div className="cs-nav-more" role="group" aria-label={translate('workbench.moreNavigation', 'More navigation')}>
            <div className="cs-nav-more-label" aria-hidden="true">{translate('workbench.moreNavigation', 'More navigation')}</div>
            {renderMenuItems(remainingMenu)}
          </div>
        )
      ) : (
        renderMenuItems(currentApp.menu, {
          collapseInactiveSections: (currentApp.menu || []).filter((item) => item.type === 'section' && item.visible && !item.parentId).length > 2
        })
      )}

      {appDynamicTabs.length > 0 && (
        <div className="cs-nav-group">
          <div className="cs-section" role="heading" aria-level={2}>
            <span><TranslatedText translationKey="menu.openPages" fallback="Open pages" /></span>
          </div>
          <ul>
            {appDynamicTabs.map((tab) => {
              const tabActive = location.pathname + location.search === tab.path;
              return (
                <li key={tab.id} style={{ position: 'relative' }}>
                  <Link to={tab.path} title={tab.title} className="cs-item" aria-current={tabActive ? 'page' : undefined}>
                    <AppIcon icon={tab.icon || 'FileText'} fallback="FileText" size={15} />
                    {sidebarOpen && <span className="cs-tab-label">{tab.title}</span>}
                  </Link>
                  {sidebarOpen && (
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleCloseDynamicTab(tab); }}
                      className="cs-tab-close"
                      title={translate('common.close', 'Close')}
                      aria-label={`${translate('common.close', 'Close')}: ${tab.title}`}
                    >
                      <X size={12} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  ) : null;

  return (
    <aside
      className="cs-rail apb-shell-sidebar"
      data-collapsed={!sidebarOpen}
      aria-label={translate('shell.navigation', 'Navigation')}
    >
      {activeWorkspace && (
        <div className="cs-rail-head">
          <div className="cs-app" title={!sidebarOpen ? workspaceText(translate, activeWorkspace, 'name') : undefined}>
            <WorkspaceTile workspace={activeWorkspace} />
            <div className="cs-app-text">
              <strong>{workspaceText(translate, activeWorkspace, 'name')}</strong>
              <small>{translate('shell.workspace', 'Workspace')}</small>
            </div>
          </div>
        </div>
      )}

      <nav>
        <ul>
          <NavItem
            icon={<Home size={15} />}
            title={translate('shell.start', 'Start')}
            to="/"
            active={isHome}
            sidebarOpen={sidebarOpen}
            onClick={() => { sessionStorage.removeItem('currentAppId'); handleMenuClick(''); }}
          />
        </ul>

        {(() => {
          const isAdminWorkspace = Boolean(activeWorkspace?.builtIn);
          const platformApp = isAdminWorkspace ? workspaceApps.find((app) => app.name === 'Platform') : null;
          const otherAdminApps = isAdminWorkspace ? workspaceApps.filter((app) => app.name !== 'Platform') : workspaceApps;

          if (isAdminWorkspace && platformApp) {
            return (
              <>
                {renderMenuItems(platformApp.menu, {
                  collapseInactiveSections: true,
                  collapseAllWhenNoActive: Boolean(currentApp && String(currentApp.id) !== String(platformApp.id))
                })}
                {otherAdminApps.length > 0 && (
                  <div className="cs-nav-group">
                    <div className="cs-section" role="heading" aria-level={2}>
                      <span>{translate('shell.inThisWorkspace', 'In this workspace')}</span>
                    </div>
                    <ul>
                      {otherAdminApps.map((app) => {
                        const open = currentInWorkspace && String(currentApp.id) === String(app.id);
                        return (
                          <li key={app.id} className={open ? 'cs-ws-app is-open' : 'cs-ws-app'}>
                            <Link
                              to={app.type === 'EXTERNAL' ? `/external-app/${app.id}` : (app.startPath || '/')}
                              onClick={() => openApp(app)}
                              className="cs-item"
                              aria-current={open && activePath === app.startPath ? 'page' : undefined}
                              data-open={open || undefined}
                              title={!sidebarOpen ? applicationName(translate, app) : undefined}
                            >
                              <AppIcon icon={app.icon} fallback="LayoutDashboard" size={15} />
                              {sidebarOpen && <span>{applicationName(translate, app)}</span>}
                            </Link>
                            {open && sidebarOpen && <div className="cs-ws-appnav">{appNavigation}</div>}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </>
            );
          }

          return workspaceApps.length > 0 ? (
            <div className="cs-nav-group">
              {/* Named after the workspace scope, so it never reads like the
                  platform menu's own "Applications" section shown on admin routes. */}
              <div className="cs-section" role="heading" aria-level={2}>
                <span>{translate('shell.inThisWorkspace', 'In this workspace')}</span>
              </div>
              <ul>
                {workspaceApps.map((app) => {
                  const open = currentInWorkspace && String(currentApp.id) === String(app.id);
                  return (
                    <li key={app.id} className={open ? 'cs-ws-app is-open' : 'cs-ws-app'}>
                      <Link
                        to={app.type === 'EXTERNAL' ? `/external-app/${app.id}` : (app.startPath || '/')}
                        onClick={() => openApp(app)}
                        className="cs-item"
                        aria-current={open && activePath === app.startPath ? 'page' : undefined}
                        data-open={open || undefined}
                        title={!sidebarOpen ? applicationName(translate, app) : undefined}
                      >
                        <AppIcon icon={app.icon} fallback="LayoutDashboard" size={15} />
                        {sidebarOpen && <span>{applicationName(translate, app)}</span>}
                      </Link>
                      {open && sidebarOpen && <div className="cs-ws-appnav">{appNavigation}</div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null;
        })()}

        {/* An application outside every workspace (e.g. opened by an old link) keeps its menu. */}
        {currentApp && !currentInWorkspace && (
          <div className="cs-nav-group">
            <div className="cs-section" role="heading" aria-level={2}>
              <span>{applicationName(translate, currentApp)}</span>
            </div>
            {appNavigation}
          </div>
        )}

        {!currentApp && (!isHome || platformHome) && hasVisibleMenu(menuItems) ? (
          renderMenuItems(menuItems, { collapseInactiveSections: true })
        ) : !currentApp && !isHome && appsLoaded && workspaceApps.length === 0 ? (
          <div className="cs-nav-group">
            <div className="cs-section" role="heading" aria-level={2}>
              <span><TranslatedText translationKey="navigation.system" fallback="System" /></span>
            </div>
            <ul>
              {systemItems.map((entry) => (
                <NavItem
                  key={entry.to}
                  icon={entry.icon}
                  title={entry.title}
                  translationKey={entry.key}
                  to={entry.to}
                  active={isActive(entry.to)}
                  sidebarOpen={sidebarOpen}
                  onClick={() => handleMenuClick(entry.to.slice(1))}
                />
              ))}
              <NavItem
                icon={<Settings size={15} />}
                title="Settings"
                translationKey="navigation.settings"
                to="/settings"
                active={isActive('/settings')}
                sidebarOpen={sidebarOpen}
                onClick={() => handleMenuClick('settings')}
              />
              <NavItem
                icon={<HelpCircle size={15} />}
                title="Help"
                translationKey="navigation.help"
                to="/help"
                active={isActive('/help')}
                sidebarOpen={sidebarOpen}
                onClick={() => handleMenuClick('help')}
              />
            </ul>
          </div>
        ) : null}
      </nav>

      <div className="cs-rail-foot">
        <button type="button" className="cs-item" onClick={toggleSidebar} title={collapseLabel} aria-label={collapseLabel}>
          {sidebarOpen ? <ChevronsLeft size={15} /> : <ChevronsRight size={15} />}
          {sidebarOpen && <span>{collapseLabel}</span>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
