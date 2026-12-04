/** Walk role-filtered menu sections in order and offer each eligible path once. Skip hidden entries, external links and the start route. */
export const applicationAreas = (menu) => {
  const areas = [];
  const seen = new Set();
  const walk = (nodes) => {
    (nodes || []).forEach((node) => {
      if (!node || node.visible === false) return;
      if (node.type === 'section' || (!node.path && Array.isArray(node.children))) {
        walk(node.children);
        return;
      }
      const path = node.path;
      if (!path || path === '/' || node.external || seen.has(path)) return;
      seen.add(path);
      areas.push({ id: node.id ?? path, title: node.title || path, translationKey: node.translationKey, path });
    });
  };
  walk(menu);
  return areas;
};

/** How many areas a tile shows before it offers "+ n more". */
export const VISIBLE_AREAS = 4;
