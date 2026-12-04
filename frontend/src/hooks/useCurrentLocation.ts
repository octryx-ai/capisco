import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cachedGet } from '../utils/apiCache';
import { appSlug, legacySlug } from '../appbuilder/utils/slug';

/**
 * Where the user is (page, application, menu item), shared by the sidebar and the help panel so the rules exist once.
 * The sidebar passes the menu it already loaded; everybody else lets the hook load it.
 */

export const PAGE_CHANGED_EVENT = 'appbuilder-page-changed';

/** Addresses outside every app menu that still count as a highlighted entry. */
export const STATIC_PATHS = ['/users', '/groups', '/roles', '/acl-management',
  '/tenants', '/auth-settings', '/menu-management', '/settings', '/help', '/assistant', '/assistant-settings', '/instance-design',
  '/system/banners', '/system/help', '/system/personal-data'];

type MenuNode = { id?: unknown; path?: string; children?: MenuNode[] };
type Application = { id: unknown; name?: string; slug?: string | null; startPath?: string; menu?: MenuNode[] };

/** Sub-paths belong to their entry (/reports/brands/x to /reports) - never the root "/". */
export const pathBelongsTo = (itemPath: string | undefined, path: string): boolean =>
  !!itemPath && itemPath !== '/' && (path === itemPath || path.startsWith(`${itemPath}/`));

export const menuContainsPath = (nodes: MenuNode[] | undefined, path: string): boolean =>
  (nodes || []).some((n) => pathBelongsTo(n.path, path) || menuContainsPath(n.children, path));

/**
 * The application a path belongs to: an embedded app by its route id; a viewer URL by the app whose menu lists it
 * (preferring the stored app, then the active workspace, else the app it was opened from). Otherwise the app whose menu
 * holds the path, and last the friendly URL whose first segment is the app slug.
 */
export function resolveCurrentApp<T extends Application>(
  path: string,
  applications: T[],
  storedAppId: string | null,
  preferredAppIds?: ReadonlySet<string> | null
): T | null {
  const externalMatch = path.match(/^\/external-app\/(\d+)/);
  if (externalMatch) return applications.find((a) => String(a.id) === externalMatch[1]) || null;
  if (/^\/appbuilder\/\d+\/view/.test(path)) {
    const pagePath = path.split('?')[0];
    // Exact match only: "/appbuilder" (the platform app's start) must not
    // claim every viewer page below it.
    const listsExactly = (nodes: MenuNode[] | undefined): boolean =>
      (nodes || []).some((n) => n.path === pagePath || listsExactly(n.children));
    const owns = (a: T) => a.startPath === pagePath || listsExactly(a.menu);
    const stored = applications.find((a) => String(a.id) === storedAppId) || null;
    if (stored && owns(stored)) return stored;
    const owners = applications.filter(owns);
    if (owners.length) return owners.find((a) => preferredAppIds?.has(String(a.id))) || owners[0];
    return stored;
  }
  const menuHasExactPath = (nodes: MenuNode[] | undefined, target: string): boolean =>
    (nodes || []).some((n) => n.path === target || menuHasExactPath(n.children, target));
  const exact = applications.find((a) => a.startPath === path || menuHasExactPath(a.menu, path));
  if (exact) return exact;
  const direct = applications.find((a) => pathBelongsTo(a.startPath, path) || menuContainsPath(a.menu, path));
  if (direct) return direct;
  const firstSegment = path.split('/').filter(Boolean)[0];
  if (firstSegment) {
    const perSlug = applications.find((a) => appSlug(a) === firstSegment)
      || applications.find((a) => legacySlug(a) === firstSegment);
    if (perSlug) return perSlug;
  }
  return null;
}

/**
 * The one menu path that is the current one: the LONGEST match, because with
 * /reports/brands/x both /reports and /reports/brands
 * would otherwise light up.
 */
export function resolveActivePath(
  path: string,
  currentApp: Application | null,
  menuItems: MenuNode[],
  pageId?: number | null
): string | null {
  const collect = (nodes: MenuNode[] | undefined): string[] =>
    (nodes || []).flatMap((n) => [n.path as string, ...collect(n.children)]).filter(Boolean);
  const candidates = collect(currentApp ? currentApp.menu : menuItems).concat(STATIC_PATHS);
  const direct = candidates
    .filter((p) => pathBelongsTo(p, path))
    .sort((a, b) => b.length - a.length)[0];
  if (direct) return direct;
  if (pageId) {
    const viewerPath = `/appbuilder/${pageId}/view`;
    const byPage = candidates.find((p) => p === viewerPath);
    if (byPage) return byPage;
  }
  return null;
}

export function findMenuItemByPath(nodes: MenuNode[] | undefined, path: string | null): MenuNode | null {
  if (!path) return null;
  for (const node of nodes || []) {
    if (node.path === path) return node;
    const nested = findMenuItemByPath(node.children, path);
    if (nested) return nested;
  }
  return null;
}

const positiveId = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** The viewer publishes its page on window; the route is the fallback for the editor. */
export function currentPageId(path: string): number | null {
  const match = path.match(/^\/appbuilder\/(\d+)\/(edit|view)/);
  if (match) return positiveId(match[1]);
  return positiveId((window as any).appBuilderPageId);
}

/**
 * Applications first, global menu ONLY when the current route is not owned by
 * an active application (and never on the clean start page "/").
 *
 * Loading `/api/menu` inside an active business application wasted a request
 * and risked leaking unrelated platform links into app-scoped navigation.
 */
function useNavigationSources(enabled: boolean, pathname: string) {
  const { user, getApiHeaders, getBackendUrl } = useAuth() as any;
  const [applications, setApplications] = useState<Application[]>([]);
  const [appsLoaded, setAppsLoaded] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuNode[]>([]);

  useEffect(() => {
    if (!enabled || !getBackendUrl) return;
    let active = true;
    const backendUrl = getBackendUrl();
    cachedGet(`${backendUrl}/api/applications/mine`, getApiHeaders())
      .then((apps) => {
        if (!active) return;
        setApplications(Array.isArray(apps) ? apps : []);
        setAppsLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setApplications([]);
        setAppsLoaded(true);
      });
    return () => { active = false; };
  }, [enabled, user, getBackendUrl, getApiHeaders]);

  const resolvedApp = useMemo(
    () => resolveCurrentApp(pathname, applications, sessionStorage.getItem('currentAppId')),
    [pathname, applications]
  );

  // Lazy-load global platform menu ONLY when outside every active application
  // and outside the start page.
  const needsGlobalMenu = enabled && appsLoaded && !resolvedApp && pathname !== '/';

  useEffect(() => {
    if (!needsGlobalMenu || !getBackendUrl) return;
    let active = true;
    const backendUrl = getBackendUrl();
    cachedGet(`${backendUrl}/api/menu`, getApiHeaders())
      .then((menu) => {
        if (!active) return;
        setMenuItems(Array.isArray(menu) ? menu : []);
      })
      .catch(() => {
        if (!active) return;
        setMenuItems([]);
      });
    return () => { active = false; };
  }, [needsGlobalMenu, user, getBackendUrl, getApiHeaders]);

  return { applications, menuItems: resolvedApp ? [] : menuItems };
}

export type CurrentLocation<T extends Application = Application> = {
  pathname: string;
  pageId: number | null;
  application: T | null;
  applicationId: number | null;
  activePath: string | null;
  menuItemId: number | null;
};

export function useCurrentLocation<T extends Application = Application>(
  given?: { applications: T[]; menuItems: MenuNode[]; preferredAppIds?: ReadonlySet<string> | null }
): CurrentLocation<T> {
  const location = useLocation();
  const loaded = useNavigationSources(!given, location.pathname);
  const applications = (given ? given.applications : loaded.applications) as T[];
  const menuItems = given ? given.menuItems : loaded.menuItems;

  const [pageId, setPageId] = useState<number | null>(() => currentPageId(location.pathname));
  useEffect(() => {
    const update = () => setPageId(currentPageId(location.pathname));
    update();
    document.addEventListener(PAGE_CHANGED_EVENT, update);
    return () => document.removeEventListener(PAGE_CHANGED_EVENT, update);
  }, [location.pathname]);

  const application = resolveCurrentApp(location.pathname, applications, sessionStorage.getItem('currentAppId'), given?.preferredAppIds);
  const activePath = useMemo(
    () => resolveActivePath(location.pathname, application, menuItems, pageId),
    [location.pathname, application, menuItems, pageId]);
  const menuItem = findMenuItemByPath(application ? application.menu : menuItems, activePath);

  return {
    pathname: location.pathname,
    pageId,
    application,
    applicationId: application ? positiveId(application.id) : null,
    activePath,
    menuItemId: menuItem ? positiveId(menuItem.id) : null,
  };
}

export default useCurrentLocation;
