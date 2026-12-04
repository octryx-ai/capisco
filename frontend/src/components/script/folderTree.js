const byName = (a, b) => a.name.localeCompare(b.name);

/** The folders under parentId sorted by name, each with its sub folders and its own scripts (sorted too). */
export const buildFolderTree = (folders, scripts, parentId = null) => folders
  .filter(folder => folder.parentId === parentId)
  .sort(byName)
  .map(folder => ({
    ...folder,
    children: buildFolderTree(folders, scripts, folder.id),
    scripts: scripts.filter(script => script.folderId === folder.id).sort(byName)
  }));

/** An expanded flag for every root folder (one without parentId). */
export const rootFolderExpansion = (folders) => {
  const expanded = {};
  folders.filter(folder => !folder.parentId).forEach(folder => {
    expanded[folder.id] = true;
  });
  return expanded;
};
