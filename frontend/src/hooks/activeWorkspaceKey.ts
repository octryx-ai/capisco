/** Where the workspace switcher keeps the user's choice; readable without the auth context (grids, links). */
export const ACTIVE_KEY = 'capisco.workspace.active';

/** The workspace the user last switched to, or null when never chosen or storage is unavailable. */
export const storedActiveWorkspace = (): string | null => {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
};
