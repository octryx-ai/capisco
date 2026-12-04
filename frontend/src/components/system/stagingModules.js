/** Use the installed module's translated display name and configuration link for each staging issue reported by the module. */

/** The installed module an entry belongs to: by its folder, else by the screen it links to. */
export const moduleOf = (entry, modules) => {
  const list = Array.isArray(modules) ? modules : [];
  const byId = list.find((m) => m && entry && m.id === entry.module);
  if (byId) return byId;
  const link = entry && typeof entry.link === 'string' ? entry.link : '';
  return list.find((m) => m && m.startPath && (link === m.startPath
    || link.startsWith(`${m.startPath}/`) || link.startsWith(`${m.startPath}?`))) || null;
};

/** The module's display name in the reader's language; the raw kind only when nothing better is known. */
export const moduleName = (entry, modules, t) => {
  const m = moduleOf(entry, modules);
  const id = (m && m.id) || (entry && entry.module) || '';
  const fallback = (m && m.name) || id || (entry && entry.kind) || '';
  return id ? t(`app.${id}.name`, { defaultValue: fallback }) : fallback;
};

/**
 * The entry's own screen, if it is a path inside this application. Anything
 * else - another origin, a protocol, a path with a backslash - is not followed.
 */
export const safeLink = (link) => (typeof link === 'string' && /^\/(?![/\\])/.test(link) && !/[\s\\]/.test(link)
  && !/^\/[^?#]*:/.test(link) ? link : null);

export const isModuleEntry = (entry) => !!(entry && (entry.module || String(entry.kind || '').startsWith('modules/')));
