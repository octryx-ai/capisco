import axios from 'axios';
import { importQuery } from '../WorkspaceOwnership/ownershipGroups';

/** Calls of /api/workspace-settings/{key} and the workspace-scoped staging export and import. */

type Headers = Record<string, string>;

export interface WorkspaceSettings {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  icon: string;
  color: string;
  startPath?: string | null;
  builtIn?: boolean;
  /** The workspace's look in the shell (see components/Layout/workspaceTheme). */
  theme?: Record<string, string>;
  owners: string[];
  builders: string[];
  rights: { manage: boolean; build: boolean; admin: boolean };
}

export interface Named {
  id: number;
  name: string;
}

export interface ContentApplication extends Named {
  icon?: string;
  type?: string;
  startPath?: string | null;
  pages: Named[];
}

export interface WorkspaceContentData {
  applications: ContentApplication[];
  workflows: Named[];
  datasets: Named[];
  mappingLists: Named[];
}

export type GlobalsByKind = Record<string, { ref: string; name: string }[]>;

export interface Person {
  username: string;
  name?: string | null;
}

export interface GeneralFields {
  name: string;
  description?: string | null;
  icon: string;
  color: string;
  startPath?: string | null;
}

const settingsUrl = (base: string, key: string) => `${base}/api/workspace-settings/${encodeURIComponent(key)}`;

export const fetchSettings = async (base: string, headers: Headers, key: string) =>
  (await axios.get(settingsUrl(base, key), { headers })).data as WorkspaceSettings;

export const saveGeneral = async (base: string, headers: Headers, key: string, fields: GeneralFields) =>
  (await axios.put(`${settingsUrl(base, key)}/general`, fields, { headers })).data;

export const saveTheme = async (base: string, headers: Headers, key: string, theme: Record<string, string>) =>
  (await axios.put(`${settingsUrl(base, key)}/theme`, theme, { headers })).data as WorkspaceSettings;

export const saveMembers = async (base: string, headers: Headers, key: string, owners: string[], builders: string[]) =>
  (await axios.put(`${settingsUrl(base, key)}/members`, { owners, builders }, { headers })).data as
    { owners: string[]; builders: string[] };

export const searchPeople = async (base: string, headers: Headers, key: string, query: string) =>
  (await axios.get(`${settingsUrl(base, key)}/people`, { headers, params: { q: query } })).data as Person[];

export const fetchContent = async (base: string, headers: Headers, key: string) =>
  (await axios.get(`${settingsUrl(base, key)}/content`, { headers })).data as WorkspaceContentData;

export const fetchGlobals = async (base: string, headers: Headers, key: string) =>
  (await axios.get(`${settingsUrl(base, key)}/globals`, { headers })).data as GlobalsByKind;

/** The workspace as a staging ZIP: everything it owns plus the Global objects it uses, without secrets. */
export const exportWorkspace = async (base: string, headers: Headers, key: string) => {
  const response = await axios.get(`${base}/api/staging/export`, {
    headers, params: { workspace: key }, responseType: 'blob'
  });
  const disposition = String(response.headers?.['content-disposition'] || '');
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || `${key}.zip`;
  return { blob: response.data as Blob, name };
};

const upload = async (url: string, headers: Headers, file: File) => {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(url, { method: 'POST', headers, body: form });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
};

/** What an import into this workspace would change; nothing is stored. */
export const previewImport = (base: string, headers: Headers, key: string, file: File, decisions: Record<string, string>) =>
  upload(`${base}/api/staging/import/preview?mirror=false${importQuery(key, decisions)}`, headers, file);

/** Imports into this workspace only; {@code force} overwrites changes made here since the last import. */
export const runImport = (base: string, headers: Headers, key: string, file: File, decisions: Record<string, string>,
                          force: boolean) =>
  upload(`${base}/api/staging/import?mirror=false&publish=true&force=${force}${importQuery(key, decisions)}`, headers, file);

/** The server's explanation of a refused request, else the technical message. */
export const settingsError = (error: any): string => {
  const data = error?.response?.data ?? error;
  if (typeof data === 'string' && data) return data;
  if (Array.isArray(data?.errors)) return data.errors.join(' ');
  return data?.message || data?.error || error?.message || String(error);
};
