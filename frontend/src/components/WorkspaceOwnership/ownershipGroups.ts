/** Splits builder lists into the picked workspace's own objects and the Global ones it may use. */

export const ALL_WORKSPACES = 'all' as const;
export type PickedWorkspace = number | typeof ALL_WORKSPACES | null;

export interface Owned {
  workspaceId?: number | null;
  global?: boolean;
  assignedWorkspaceIds?: number[];
}

export const isGlobal = (item: Owned): boolean => item.workspaceId === null || item.workspaceId === undefined;

/** Own objects first, Global second; with "all workspaces" every workspace object counts as own. */
export const groupByOwner = <T extends Owned>(items: T[], picked: PickedWorkspace): { own: T[]; global: T[] } => {
  const own: T[] = [];
  const global: T[] = [];
  items.forEach(item => {
    if (isGlobal(item)) global.push(item);
    else if (picked === ALL_WORKSPACES || picked === null || item.workspaceId === picked) own.push(item);
  });
  return { own, global };
};

/** Whether an application belongs to the picked workspace; every application for "All workspaces". */
export const inPickedWorkspace = (app: { workspaceId?: number | null }, picked: PickedWorkspace): boolean =>
  picked === ALL_WORKSPACES || picked === null || app.workspaceId === picked;

/** Query parameters of a staging import into one workspace, with the decisions on Global conflicts. */
export const importQuery = (workspaceKey: string, decisions: Record<string, string>): string => {
  let query = workspaceKey ? `&workspace=${encodeURIComponent(workspaceKey)}` : '';
  if (Object.keys(decisions).length) query += `&decisions=${encodeURIComponent(JSON.stringify(decisions))}`;
  return query;
};
