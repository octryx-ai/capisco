import axios from 'axios';

/** Calls of /api/workspace-ownership: the builder's workspaces, moves, assignments, copies and the migration report. */

export const OWNERSHIP_API = '/api/workspace-ownership';

export interface BuildableWorkspace {
  id: number;
  key: string;
  name: string;
  icon?: string;
  color?: string;
  builtIn?: boolean;
}

export interface OwnerInfo {
  kind: string;
  ref: string;
  name: string;
  workspaceId: number | null;
  global: boolean;
  assignedWorkspaceIds: number[];
}

type Headers = Record<string, string>;

export const fetchBuildableWorkspaces = async (base: string, headers: Headers) => {
  const { data } = await axios.get(`${base}${OWNERSHIP_API}/workspaces`, { headers });
  return { workspaces: (data?.workspaces || []) as BuildableWorkspace[], admin: Boolean(data?.admin) };
};

export const moveToGlobal = async (base: string, headers: Headers, kind: string, id: number | string) =>
  (await axios.post(`${base}${OWNERSHIP_API}/${kind}/${id}/move-to-global`, null, { headers })).data as OwnerInfo;

export const moveToWorkspace = async (base: string, headers: Headers, kind: string, id: number | string, workspaceId: number) =>
  (await axios.post(`${base}${OWNERSHIP_API}/${kind}/${id}/move-to-workspace`, { workspaceId }, { headers })).data as OwnerInfo;

export const setAssignments = async (base: string, headers: Headers, kind: string, ref: number | string, workspaceIds: number[]) =>
  (await axios.put(`${base}${OWNERSHIP_API}/${kind}/${ref}/assignments`, { workspaceIds }, { headers })).data as OwnerInfo;

export const copyApplication = async (base: string, headers: Headers, applicationId: number, workspaceId: number, name?: string) =>
  (await axios.post(`${base}${OWNERSHIP_API}/applications/${applicationId}/copy`, { workspaceId, name }, { headers })).data;

export const fetchMigrationReport = async (base: string, headers: Headers) =>
  (await axios.get(`${base}${OWNERSHIP_API}/migration-report`, { headers })).data;

/** The server's explanation of a refused request, else the technical message. */
export const ownershipError = (error: any): string => {
  const data = error?.response?.data;
  if (typeof data === 'string' && data) return data;
  return data?.message || data?.error || error?.message || String(error);
};
