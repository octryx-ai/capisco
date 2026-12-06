import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useWorkspaces } from '../../hooks/useWorkspaces';
import { BuildableWorkspace } from './ownershipApi';
import { ALL_WORKSPACES, PickedWorkspace } from './ownershipGroups';
import useBuildableWorkspaces from './useBuildableWorkspaces';

/*
 * The workspace the App Builder, workflow, dataset and list editors work in: the one named in the address
 * (?workspace=key, set by the workspace settings), else the active workspace. Administrators switch with the
 * workspace switcher; in Administration they see all workspaces. The server checks every save regardless.
 */

export interface UseBuilderWorkspace {
  workspaces: BuildableWorkspace[];
  picked: PickedWorkspace;
  pickedWorkspace: BuildableWorkspace | null;
  admin: boolean;
  loading: boolean;
  /** The context workspace id, or null for "All workspaces". */
  workspaceId: number | null;
}

interface ContextSource {
  key?: string;
  id?: number | string;
  builtIn?: boolean;
}

/** The editors' workspace: the address's, else the active one; Administration means all workspaces (admins only). */
export const contextWorkspace = (routeKey: string | null, active: ContextSource | null, workspaces: BuildableWorkspace[],
                                 admin: boolean): PickedWorkspace => {
  const named = routeKey ? workspaces.find(ws => ws.key === routeKey) : undefined;
  const source: ContextSource | null = named || active;
  if (!source) return admin ? ALL_WORKSPACES : workspaces[0]?.id ?? null;
  if (source.builtIn) return admin ? ALL_WORKSPACES : null;
  const known = workspaces.find(ws => ws.key === source.key);
  if (known) return known.id;
  const id = Number(source.id);
  return Number.isFinite(id) && id > 0 ? id : null;
};

export const useBuilderWorkspace = (): UseBuilderWorkspace => {
  const { workspaces, admin, loading } = useBuildableWorkspaces();
  const { active, setActive, workspaces: mine } = useWorkspaces();
  const location = useLocation();
  const routeKey = new URLSearchParams(location.search).get('workspace');

  // An editor opened from a workspace's settings makes that workspace the active one, so the shell agrees.
  useEffect(() => {
    if (routeKey && active && routeKey !== active.key && mine.some(ws => ws.key === routeKey)) setActive(routeKey);
  }, [routeKey, active, mine, setActive]);

  const picked = useMemo(() => (loading ? null : contextWorkspace(routeKey, active, workspaces, admin)),
    [loading, routeKey, active, workspaces, admin]);
  const pickedWorkspace = typeof picked === 'number' ? workspaces.find(ws => ws.id === picked) || null : null;
  return { workspaces, picked, pickedWorkspace, admin, loading,
    workspaceId: typeof picked === 'number' ? picked : null };
};

export default useBuilderWorkspace;
