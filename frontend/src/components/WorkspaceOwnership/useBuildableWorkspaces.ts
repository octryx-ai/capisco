import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { BuildableWorkspace, fetchBuildableWorkspaces } from './ownershipApi';

export interface UseBuildableWorkspaces {
  workspaces: BuildableWorkspace[];
  admin: boolean;
  loading: boolean;
}

/** The workspaces the signed-in user builds in (all of them for an administrator), loaded once per mount. */
export const useBuildableWorkspaces = (): UseBuildableWorkspaces => {
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [workspaces, setWorkspaces] = useState<BuildableWorkspace[]>([]);
  const [admin, setAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchBuildableWorkspaces(getBackendUrl(), getApiHeaders())
      .then(result => { if (!cancelled) { setWorkspaces(result.workspaces); setAdmin(result.admin); } })
      .catch(() => { if (!cancelled) setWorkspaces([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // Once per mount: auth callbacks may be new on every render.
  }, []);

  return { workspaces, admin, loading };
};

export default useBuildableWorkspaces;
