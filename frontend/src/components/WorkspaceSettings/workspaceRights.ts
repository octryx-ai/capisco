/** What a user may do in a workspace; the server checks every request again. */

export type WorkspaceRole = 'owner' | 'builder' | null | undefined;

export interface RightsWorkspace {
  key?: string;
  builtIn?: boolean;
  virtual?: boolean;
  myRole?: WorkspaceRole;
}

/** The gear next to the workspace name: owners, builders and administrators of a business workspace. */
export const canOpenWorkspaceSettings = (workspace: RightsWorkspace | null | undefined, isAdmin: boolean): boolean => {
  if (!workspace || workspace.builtIn || workspace.virtual || !workspace.key) return false;
  return isAdmin || workspace.myRole === 'owner' || workspace.myRole === 'builder';
};

/** Only the Administration workspace (or a shell without workspaces) shows the platform menu with the build tools. */
export const showsPlatformMenu = (workspace: RightsWorkspace | null | undefined): boolean =>
  !workspace || Boolean(workspace.builtIn);

/** The address of a workspace's settings, optionally on one tab. */
export const workspaceSettingsPath = (key: string, tab?: string): string =>
  `/workspaces/${encodeURIComponent(key)}/settings${tab ? `?tab=${tab}` : ''}`;
