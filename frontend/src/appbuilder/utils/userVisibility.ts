/** Who the signed-in user is, for role- and group-based visibility of widgets. */

/** Roles of the signed-in user (AuthContext stores user_data in localStorage). */
export const getCurrentUserRoles = (): string[] => {
  const simulated = (window as any).__capiscoSimulatedRoles;
  if (Array.isArray(simulated)) return simulated;
  try {
    const raw = localStorage.getItem('user_data');
    if (!raw) return [];
    const user = JSON.parse(raw);
    return Array.isArray(user?.roles) ? user.roles : [];
  } catch (_e) {
    return [];
  }
};

/** Groups of the signed-in user (user_data in localStorage). */
export const getCurrentUserGroups = (): string[] => {
  const simulated = (window as any).__capiscoSimulatedGroups;
  if (Array.isArray(simulated)) return simulated;
  try {
    const raw = localStorage.getItem('user_data');
    if (!raw) return [];
    const user = JSON.parse(raw);
    return Array.isArray(user?.groups) ? user.groups : [];
  } catch (_e) {
    return [];
  }
};

/**
 * Group-based visibility: visibleGroups is a comma-separated, case-insensitive list of group names.
 * Empty or undefined means visible to everyone.
 */
export const isVisibleForGroups = (
  visibleGroups: string | undefined | null,
  userGroups: string[] | undefined | null
): boolean => {
  if (!visibleGroups || !visibleGroups.trim()) return true;
  const wanted = visibleGroups.split(',').map(g => g.trim().toLowerCase()).filter(Boolean);
  if (wanted.length === 0) return true;
  const own = (userGroups || []).map(g => String(g).toLowerCase());
  return wanted.some(g => own.includes(g));
};

/**
 * Role-based visibility: visibleRoles is a comma-separated list, and empty or undefined means visible to everyone.
 * The ROLE_ prefix is stripped on both sides before comparing with the AuthContext roles.
 */
export const isVisibleForRoles = (
  visibleRoles: string | undefined | null,
  userRoles: string[] | undefined | null
): boolean => {
  if (!visibleRoles || !visibleRoles.trim()) return true;
  const wanted = visibleRoles
    .split(',')
    .map(r => r.trim().toUpperCase().replace(/^ROLE_/, ''))
    .filter(Boolean);
  if (wanted.length === 0) return true;
  const have = (userRoles || []).map(r => String(r).toUpperCase().replace(/^ROLE_/, ''));
  return wanted.some(w => have.includes(w));
};
