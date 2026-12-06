import React, { useEffect } from 'react';
import { recordVisit } from './recent';
import { useAssistant } from '../../assistant/AssistantState';
// The assistant button looks the same in every shell; its style lives with the workbench presentation.
import '../../appbuilder/workbenchPresentation.css';
import { Sparkles, UserCircle, Settings, LogOut, Search, PanelLeftClose, PanelLeftOpen, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ThemeToggle from '../common/ThemeToggle';
import PiiMaskingToggle from '../../privacy/PiiMaskingToggle';
import UserMenu from './UserMenu';
import NotificationBell from './NotificationBell';
import HelpButton from '../../help/HelpButton';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import useCurrentLocation, { findMenuItemByPath } from '../../hooks/useCurrentLocation';
import { applicationName } from '../../utils/applicationText';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import capiscoLogo from '../../assets/capisco-logo.png';
import { detectEnvironment } from './environment';
import { menuLabel } from './menuText';
import { usePageName } from '../../appbuilder/utils/usePageName';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

const STATIC_TITLES = {
  appbuilder: 'App Builder',
  workflows: 'Workflows',
  scripts: 'Scripts',
  users: 'Users',
  groups: 'Groups',
  roles: 'Roles',
  tenants: 'Tenants',
  settings: 'Settings',
  profile: 'Profile',
  help: 'Help',
  approvals: 'Approvals',
  'acl-management': 'ACL Management',
  'auth-settings': 'Authentication',
  'menu-management': 'Menus',
  'applications-management': 'Applications',
  'instance-design': 'Instance Design',
  'audit-log': 'Audit Log',
  'language-management': 'Languages',
  'list-manager': 'List Manager',
  'reference-lists': 'Reference Lists',
  'data-management/datasources': 'Datasources',
  'data-management/datasets': 'Datasets',
  'data-management/cloud-accounts': 'Cloud Accounts',
  'data-management/modelling': 'Modelling',
  'data-management/workbench': 'Workbench',
  ontology: 'Ontology',
  objects: 'Objects',
  taxonomies: 'Taxonomies',
  'system/banners': 'Banners',
  'system/help': 'Help Pages',
  'system/messaging': 'Messaging'
};

// App Builder sub-pages: shown as "App Builder › <page>" instead of only "App Builder".
// Literal keys on purpose, so the i18n seed check can follow every one of them.
const builderPageTitle = (translate, segment) => {
  switch (segment) {
    case 'list-management':
      return translate('shell.crumbReferenceLists', 'Reference lists');
    case 'forms':
    case 'dialogs':
      return translate('shell.crumbDialogs', 'Forms');
    case 'custom-widgets':
      return translate('shell.crumbCustomWidgets', 'Custom widgets');
    case 'query-library':
      return translate('shell.crumbQueryLibrary', 'Query library');
    default:
      return '';
  }
};

const humanizePath = segment => {
  if (!segment) return '';
  if (STATIC_TITLES[segment]) return STATIC_TITLES[segment];
  // An object page or exploration names its object itself; its key is no title.
  if (/^objects\//.test(segment)) return STATIC_TITLES.objects;
  return segment
    .split('/')
    .pop()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, ch => ch.toUpperCase());
};

/* The command bar contains workspace navigation, breadcrumbs, search and session controls. */
const Header = ({ user, logout, brandLabel, showSidebar = true, sidebarOpen, toggleSidebar, openSearch, workspace }) => {
  const navigate = useNavigate();
  const assistant = useAssistant();
  const { t } = useTranslation(['translation', 'common', 'core']);
  const { translate } = useDynamicTranslation();
  const here = useCurrentLocation();
  const environment = detectEnvironment();

  const app = here.application;
  const item = app ? findMenuItemByPath(app.menu, here.activePath) : null;
  const studioMatch = here.pathname.match(/^\/appbuilder\/(\d+)\/(edit|view)/);
  const isStudioEdit = Boolean(studioMatch && studioMatch[2] === 'edit');
  const builderSub = !app ? (here.pathname.match(/^\/appbuilder\/([a-z-]+)(?:\/|$)/) || [])[1] : undefined;
  const builderPage = builderSub ? builderPageTitle(translate, builderSub) : '';
  const studioPageName = usePageName(!app && studioMatch ? studioMatch[1] : null);
  // Inside the builder (studio, its libraries) the crumbs read "App Builder › <page>".
  const builderChild = !app && studioMatch ? studioPageName || translate('shell.crumbPageFallback', 'Page {id}', { id: studioMatch[1] }) : builderPage;
  const staticKey = !app && here.activePath ? here.activePath.replace(/^\//, '') : '';
  const fallbackStatic = humanizePath(staticKey || (!app && here.pathname !== '/' ? here.pathname.replace(/^\//, '') : ''));
  const pageTitle = item
    ? menuLabel(translate, item)
    : isStudioEdit
      ? translate('menu.appbuilder', 'App Builder')
      : staticKey
        ? translate(`navigation.${staticKey}`, fallbackStatic, 'navigation')
        : fallbackStatic;

  const visitPath = here.pathname;
  const appLabel = app ? applicationName(translate, app) : '';
  useEffect(() => {
    const title = builderChild || pageTitle;
    if (!title || visitPath === '/') return;
    recordVisit(user?.username, {
      path: visitPath + window.location.search,
      title,
      app: builderChild ? translate('menu.appbuilder', 'App Builder') : appLabel,
      appId: app?.id ?? null
    });
  }, [visitPath, pageTitle, appLabel, builderChild]);

  const userMenuItems = [
    {
      id: 'profile',
      label: t('app.userMenu.profile', 'View profile'),
      icon: <UserCircle size={14} className="text-gray-500 dark:text-gray-400" />,
      to: '/profile'
    },
    { id: 'settings', label: t('navigation.settings', 'Settings'), icon: <Settings size={14} className="text-gray-500 dark:text-gray-400" />, to: '/settings' },
    {
      id: 'logout',
      label: t('app.userMenu.signOut', 'Sign out'),
      icon: <LogOut size={14} />,
      tone: 'danger',
      separatorBefore: true,
      onSelect: () => {
        logout?.();
        navigate('/login');
      }
    }
  ];

  const collapseLabel = sidebarOpen ? translate('shell.collapseNavigation', 'Collapse navigation') : translate('shell.expandNavigation', 'Expand navigation');

  const clearAppScope = () => {
    sessionStorage.removeItem('currentAppId');
  };

  return (
    <header className="cs-topbar apb-shell-header">
      <div className="cs-topbar-left">
        <Link to="/" className="cs-brand" onClick={clearAppScope} aria-label={translate('shell.home', 'Home')}>
          <img src={capiscoLogo} alt="" width="24" height="17" />
          <span>{brandLabel || 'Capisco'}</span>
        </Link>
        {workspace?.active && (
          <>
            <span className="cs-divider" aria-hidden="true" />
            <WorkspaceSwitcher workspaces={workspace.workspaces} active={workspace.active} onSelect={workspace.setActive} />
          </>
        )}

        {showSidebar && (
          <>
            <span className="cs-divider" aria-hidden="true" />
            <button type="button" className="cs-icon-btn" onClick={toggleSidebar} aria-label={collapseLabel} title={collapseLabel}>
              {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            </button>
          </>
        )}

        {(app || pageTitle) && <span className="cs-divider" aria-hidden="true" />}
        <nav className="cs-crumbs" aria-label={translate('shell.breadcrumb', 'You are here')}>
          {builderChild && (
            <>
              <Link to="/appbuilder" className="cs-crumb-app">
                <span>{translate('menu.appbuilder', 'App Builder')}</span>
              </Link>
              <ChevronRight size={13} className="cs-crumb-sep" aria-hidden="true" />
              <span className="cs-crumb-current" aria-current="page">
                {builderChild}
              </span>
            </>
          )}
          {app && (
            <Link to={app.startPath || '/'} className="cs-crumb-app" onClick={() => sessionStorage.setItem('currentAppId', String(app.id))}>
              <AppIcon icon={app.icon} fallback="LayoutDashboard" size={14} color={app.color || 'var(--cs-accent)'} />
              <span>{applicationName(translate, app)}</span>
            </Link>
          )}
          {app && pageTitle && <ChevronRight size={13} className="cs-crumb-sep" aria-hidden="true" />}
          {!builderChild && pageTitle && (
            <span className="cs-crumb-current" aria-current="page">
              {pageTitle}
            </span>
          )}
        </nav>
      </div>

      <div className="cs-topbar-right">
        <button
          type="button"
          className="cs-search"
          onClick={openSearch}
          aria-label={translate('shell.search', 'Search applications and pages')}
          aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        >
          <Search size={14} />
          <span>{translate('shell.searchPlaceholder', 'Search applications and pages…')}</span>
          <kbd className="cs-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>

        <span className="cs-env" data-env={environment.id} title={translate('shell.environment', 'Installation')}>
          <i className="cs-env-dot" aria-hidden="true" />
          {environment.label}
        </span>

        <div className="cs-actions">
          {assistant?.visible ? (
            <button type="button" className="cs-icon-btn" onClick={assistant.openDrawer} aria-label={t('assistant.open')} title={t('assistant.open')}>
              <Sparkles size={16} />
            </button>
          ) : null}
          <HelpButton />
          {/* Mask personal data - per user, decided and applied on the server */}
          <PiiMaskingToggle enabled={Boolean(user)} />
          <ThemeToggle />
          <LanguageSwitcher />
          <NotificationBell enabled={Boolean(user)} />
          <UserMenu user={user} items={userMenuItems} />
        </div>
      </div>
    </header>
  );
};

export default Header;
