/** Navigation is projected only from the current application's permitted menu. */
export const permittedNavigationPaths = (menu: unknown): any[] => {
  const paths = new Map<string, any>();
  const visit = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    nodes.forEach(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item) || item.visible === false || item.external === true) return;
      if (typeof item.path === 'string' && /^\/(?!\/)[^\s\\]*$/.test(item.path) && !paths.has(item.path)) paths.set(item.path, item);
      visit(item.children);
    });
  };
  visit(menu);
  return [...paths.values()];
};

export const primaryNavigationItems = (value: string, menu: any[], filters: Record<string, unknown> = {}): any[] => {
  let requested;
  try {
    requested = JSON.parse(value || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(requested)) return [];
  const available = new Map(permittedNavigationPaths(menu).map(item => [item.path, item]));
  const included = new Set<string>();
  return requested.flatMap(config => {
    if (!config || typeof config !== 'object' || Array.isArray(config) || typeof config.path !== 'string' || included.has(config.path)) return [];
    const item = available.get(config.path);
    if (!item) return [];
    included.add(config.path);
    const keys: string[] = Array.isArray(config.filterParams)
      ? [
          ...new Set<string>(config.filterParams.filter((key: unknown): key is string => typeof key === 'string' && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)))
        ].slice(0, 12)
      : [];
    const query = new URLSearchParams();
    keys.forEach(key => {
      if (Object.prototype.hasOwnProperty.call(filters, key) && filters[key] !== undefined && filters[key] !== null) query.set(key, String(filters[key]));
    });
    const navigationPath = query.size ? `${item.path}${item.path.includes('?') ? '&' : '?'}${query}` : item.path;
    const label = typeof config.label === 'string' && config.label.trim() ? config.label : undefined;
    return [
      {
        ...item,
        icon: typeof config.icon === 'string' && config.icon.trim() ? config.icon : item.icon,
        title: label || item.title,
        translationKey: label ? null : (item.translationKey ?? null),
        ...(keys.length ? { navigationPath } : {})
      }
    ];
  });
};
