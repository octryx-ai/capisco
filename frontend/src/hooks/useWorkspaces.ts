import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { cachedGet, invalidate } from '../utils/apiCache';
import { textOnBackground } from '../appbuilder/utils/contrast';
import { ACTIVE_KEY, storedActiveWorkspace } from './activeWorkspaceKey';

/*
 * Workspaces group applications; GET /api/workspaces/mine returns only those the user may open.
 * Without that endpoint (404) they are derived from /api/applications/mine, see `source`.
 */

export interface WorkspaceApplication {
  id: number | string;
  name: string;
  type?: string;
  startPath?: string;
  icon?: string;
  color?: string;
  description?: string;
  menu?: unknown[];
  [key: string]: unknown;
}

export interface Workspace {
  id: string;
  key: string;
  name: string;
  description?: string;
  /** Lucide icon name, e.g. "ShieldAlert". Rendered with the shared AppIcon. */
  icon: string;
  /** Any hex colour; the icon on it uses workspaceIconColor. */
  color: string;
  /** The administration workspace: fixed, ADMIN only, cannot be deleted. */
  builtIn?: boolean;
  /** Page or route opening the workspace leads to; empty = the start page. */
  startPath?: string | null;
  /** The signed-in user's part in this workspace: owner, builder or none. */
  myRole?: 'owner' | 'builder' | null;
  /** The workspace's own look in the shell (accent, page background, header and sidebar colours, mode). */
  theme?: Record<string, string>;
  /** The trailing "Applications" group of unassigned applications; it has no settings. */
  virtual?: boolean;
  applications: WorkspaceApplication[];
}

/** Where opening a workspace leads: its start path when it is an address inside the application, else the start page. */
export const workspaceStartPath = (workspace: Pick<Workspace, 'startPath'> | null | undefined): string => {
  const path = (workspace?.startPath || '').trim();
  return /^\/(?![/\\])\S*$/.test(path) ? path : '/';
};

/** Quick-pick palette (house accents plus slate); white icons reach 4.5:1 on each. Any other hex colour is allowed too. */
export const WORKSPACE_COLORS = ['#43539c', '#2f736d', '#316989', '#8a6725', '#70478c', '#3d7440', '#475569'] as const;

/** Lower-case #rrggbb for a valid #rgb or #rrggbb colour, otherwise null; mirrors the backend's AppWorkspaceRules. */
export const normalizeHexColor = (value: string | null | undefined): string | null => {
  const c = (value ?? '').trim().toLowerCase();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(c)) return null;
  return c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c;
};

/** Icon colour on a workspace fill: near-black or white, whichever contrasts more. */
export const workspaceIconColor = (background: string | null | undefined): string =>
  textOnBackground(normalizeHexColor(background) ?? undefined) ?? '#ffffff';

export const WORKSPACES_CHANGED = 'capisco-workspaces-changed';
const ACTIVE_CHANGED = 'capisco-workspace-active-changed';

const isAdminApplication = (app: WorkspaceApplication) =>
  /platform|administration|admin/i.test(`${app.name || ''} ${(app as any).key || ''}`);

/** Fallback while /api/workspaces/mine does not exist. Exported for tests. */
export const deriveWorkspaces = (applications: WorkspaceApplication[], isAdmin: boolean): Workspace[] => {
  const admin = applications.filter(isAdminApplication);
  const work = applications.filter((app) => !isAdminApplication(app));
  const result: Workspace[] = [];
  if (work.length > 0) {
    result.push({ id: 'applications', key: 'applications', name: 'Applications', description: 'All applications available to you',
      icon: 'LayoutGrid', color: WORKSPACE_COLORS[0], applications: work });
  }
  if (isAdmin) {
    result.push({ id: 'administration', key: 'administration', name: 'Administration', description: 'Access, build tools and platform settings',
      icon: 'Settings', color: WORKSPACE_COLORS[6], builtIn: true, applications: admin });
  }
  return result;
};

/** A workspace's name or description in the reader's language, the typed text as fallback. */
export const workspaceText = (
  translate: (key: string, fallback: string) => string,
  workspace: Pick<Workspace, 'key' | 'name' | 'description'> | null | undefined,
  part: 'name' | 'description'
): string => {
  if (!workspace) return '';
  const typed = (part === 'name' ? workspace.name : workspace.description) || '';
  if (part === 'description' && !typed) return '';
  return translate(`workspace.${workspace.key}.${part}`, typed);
};

const readActive = storedActiveWorkspace;
const writeActive = (key: string) => { try { localStorage.setItem(ACTIVE_KEY, key); } catch { /* private mode */ } };

export interface UseWorkspaces {
  workspaces: Workspace[];
  /** The workspace the user is in: the stored one, else the first. null while loading or when there is none. */
  active: Workspace | null;
  setActive: (key: string) => void;
  /** The workspace that contains an application (for deep links: open an app, land in its workspace). */
  workspaceOfApplication: (applicationId: number | string) => Workspace | null;
  loading: boolean;
  /** 'api' = real workspaces; 'derived' = fallback from /api/applications/mine. */
  source: 'api' | 'derived' | null;
}

export const useWorkspaces = (): UseWorkspaces => {
  const { getBackendUrl, getApiHeaders, hasRole, user } = useAuth() as any;
  const isAdmin = Boolean(hasRole?.('ADMIN'));
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [source, setSource] = useState<'api' | 'derived' | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeKey, setActiveKey] = useState<string | null>(readActive);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    const load = async () => {
      const base = getBackendUrl();
      const headers = getApiHeaders();
      try {
        const data = await cachedGet(`${base}/api/workspaces/mine`, headers);
        if (!cancelled && Array.isArray(data)) { setWorkspaces(data); setSource('api'); setLoading(false); return; }
      } catch (error) {
        // Only a 404 gets derived workspaces; any other failure shows the applications ungrouped.
        if (!/HTTP 404/.test(String((error as Error)?.message))) {
          console.warn('Workspaces could not be loaded:', error);
          if (!cancelled) { setWorkspaces([]); setSource(null); setLoading(false); }
          return;
        }
      }
      try {
        const apps = await cachedGet(`${base}/api/applications/mine`, headers);
        if (!cancelled) { setWorkspaces(deriveWorkspaces(Array.isArray(apps) ? apps : [], isAdmin)); setSource('derived'); }
      } catch {
        if (!cancelled) { setWorkspaces([]); setSource(null); }
      }
      if (!cancelled) setLoading(false);
    };
    load();
    // After an admin change the cached answers are stale: drop them first.
    const reload = () => { invalidate('/api/workspaces'); invalidate('/api/applications/mine'); load(); };
    window.addEventListener(WORKSPACES_CHANGED, reload);
    return () => { cancelled = true; window.removeEventListener(WORKSPACES_CHANGED, reload); };
  }, [user, getBackendUrl, getApiHeaders, isAdmin]);

  const active = useMemo(
    () => workspaces.find((ws) => ws.key === activeKey) || workspaces[0] || null,
    [workspaces, activeKey]
  );
  // Every component using the hook follows a switch made anywhere in the app.
  useEffect(() => {
    const follow = (event: Event) => setActiveKey((event as CustomEvent<string>).detail);
    window.addEventListener(ACTIVE_CHANGED, follow);
    return () => window.removeEventListener(ACTIVE_CHANGED, follow);
  }, []);
  const setActive = useCallback((key: string) => {
    writeActive(key); setActiveKey(key);
    window.dispatchEvent(new CustomEvent(ACTIVE_CHANGED, { detail: key }));
  }, []);
  const workspaceOfApplication = useCallback(
    (applicationId: number | string) =>
      workspaces.find((ws) => ws.applications.some((app) => String(app.id) === String(applicationId))) || null,
    [workspaces]
  );

  return { workspaces, active, setActive, workspaceOfApplication, loading, source };
};

export default useWorkspaces;
