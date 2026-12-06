/** Where a row of the Content tab opens: the existing editor, with the workspace as its context. */

export type ContentKind = 'application' | 'page' | 'workflow' | 'dataset' | 'mappingList';

const withWorkspace = (path: string, workspaceKey: string, extra: Record<string, string> = {}): string => {
  const params = new URLSearchParams({ workspace: workspaceKey, ...extra });
  return `${path}?${params.toString()}`;
};

export const editorLink = (kind: ContentKind, id: number | string, workspaceKey: string): string => {
  switch (kind) {
    case 'application':
      return withWorkspace('/appbuilder', workspaceKey, { application: String(id) });
    case 'page':
      return withWorkspace(`/appbuilder/${id}/edit`, workspaceKey);
    case 'workflow':
      return withWorkspace(`/workflows/${id}/edit`, workspaceKey);
    case 'dataset':
      return withWorkspace('/data-management/datasets', workspaceKey, { open: String(id) });
    case 'mappingList':
      return withWorkspace('/reference-lists', workspaceKey, { open: String(id) });
  }
};

/** Where a new object of a kind is created inside the workspace. */
export const creatorLink = (kind: Exclude<ContentKind, 'page'>, workspaceKey: string): string => {
  switch (kind) {
    case 'application':
      return withWorkspace('/appbuilder', workspaceKey);
    case 'workflow':
      return withWorkspace('/workflows/create', workspaceKey);
    case 'dataset':
      return withWorkspace('/data-management/datasets', workspaceKey, { open: 'new' });
    case 'mappingList':
      return withWorkspace('/reference-lists', workspaceKey);
  }
};

/** The numeric id an editor was asked to open (?open=12), 'new' for a new one, else null. */
export const requestedEditorTarget = (search: string): number | 'new' | null => {
  const value = new URLSearchParams(search).get('open');
  if (value === 'new') return 'new';
  return value && /^\d+$/.test(value) ? Number(value) : null;
};

/** The ontology editor of the workspace, and its object search. */
export const ontologyEditorLink = (workspaceKey: string): string => withWorkspace('/ontology', workspaceKey);
export const objectSearchLink = (workspaceKey: string): string => withWorkspace('/objects', workspaceKey);
