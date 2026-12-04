const hasParent = (t) => t.parentId !== null && t.parentId !== undefined;
const notEmpty = (w) => w !== null && w !== undefined && String(w).trim() !== '';
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/**
 * The tenant hierarchy as a tree, children sorted by name. A tenant whose parent is missing is kept at the top
 * level and listed in `orphans`, never dropped.
 */
export const buildTenantTree = (tenants) => {
  const byId = new Map(tenants.map(t => [t.id, t]));
  const childrenOf = new Map();
  const roots = [];
  tenants.forEach(t => {
    const parent = hasParent(t) ? byId.get(t.parentId) : null;
    if (!parent) {
      roots.push(t);
      return;
    }
    if (!childrenOf.has(parent.id)) childrenOf.set(parent.id, []);
    childrenOf.get(parent.id).push(t);
  });
  roots.sort(byName);
  childrenOf.forEach(list => list.sort(byName));
  const orphans = new Set(roots.filter(hasParent).map(t => t.id));
  return { byId, childrenOf, roots, orphans };
};

/** The aliases of each tenant, in key order. */
export const groupAliasesByTenant = (aliases) => {
  const byTenant = new Map();
  [...aliases]
    .sort((a, b) => a.aliasKey.localeCompare(b.aliasKey, undefined, { sensitivity: 'base' }))
    .forEach(alias => {
      if (!byTenant.has(alias.tenantId)) byTenant.set(alias.tenantId, []);
      byTenant.get(alias.tenantId).push(alias);
    });
  return byTenant;
};

/**
 * The ids a search leaves standing: every match plus the ancestors needed to reach it. Returns null when the
 * search is empty.
 */
export const matchingTenantIds = (search, tenants, tree, aliasesOf) => {
  const term = search.trim().toLowerCase();
  if (!term) return null;
  const keep = new Set();
  tenants.forEach(t => {
    const haystack = [t.name, t.externalKey,
      ...(aliasesOf.get(t.id) || []).map(a => a.aliasKey)]
      .map(v => (v === null || v === undefined ? '' : String(v).toLowerCase()));
    if (!haystack.some(v => v.includes(term))) return;
    let current = t;
    const seen = new Set();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      keep.add(current.id);
      current = hasParent(current) ? tree.byId.get(current.parentId) : null;
    }
  });
  return keep;
};

/**
 * Data ids held by more than one tenant. The tenant filter puts subtree ids into every query, so such tenants see
 * each other's rows.
 */
export const duplicateDataIds = (tenants) => {
  const count = new Map();
  tenants.map(t => t.externalKey).filter(notEmpty).map(String)
    .forEach(w => count.set(w, (count.get(w) || 0) + 1));
  return new Set([...count.entries()].filter(([, n]) => n > 1).map(([w]) => w));
};

/**
 * Tenants with no data id anywhere in their subtree: their users see empty pages. A node without an id of its own
 * whose children have one is fine, which matches the server's tenant access check.
 */
export const tenantsWithoutDataId = (tenants) => {
  const children = new Map();
  tenants.forEach(t => {
    if (!hasParent(t)) return;
    if (!children.has(t.parentId)) children.set(t.parentId, []);
    children.get(t.parentId).push(t);
  });
  const inSubtree = (root) => {
    // The seen set guards against an accidental cycle in the hierarchy data.
    const seen = new Set();
    const open = [root];
    while (open.length > 0) {
      const current = open.pop();
      if (seen.has(current.id)) continue;
      seen.add(current.id);
      if (notEmpty(current.externalKey)) return true;
      (children.get(current.id) || []).forEach(k => open.push(k));
    }
    return false;
  };
  return new Set(tenants.filter(t => !notEmpty(t.externalKey) && !inSubtree(t)).map(t => t.id));
};
