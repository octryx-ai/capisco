export interface RecoveryCandidate {
  savedAt: number;
  layoutJson: string;
}

export const autosaveKey = (pageId?: string) => `capisco.autosave.v1:${pageId ?? 'default'}`;

export const removeAutosave = (pageId?: string) => {
  try { localStorage.removeItem(autosaveKey(pageId)); } catch { /* ignore */ }
};

/** Writes the local crash backup of the unsaved layout, tied to the server snapshot it started from. */
export const writeAutosave = (pageId: string | undefined, backup: {
  baseSnapshot: string | null;
  baseRevisionId: string | null;
  layoutJson: string;
}) => {
  try {
    localStorage.setItem(autosaveKey(pageId), JSON.stringify({ savedAt: Date.now(), ...backup }));
  } catch { /* quota exceeded - ignore */ }
};

/**
 * The local backup worth offering after loading `loadedJson`, or null.
 * A backup whose server base changed (restored revision, other tab) is stale and removed.
 */
export const readRecoveryCandidate = (pageId: string | undefined, loadedJson: string): RecoveryCandidate | null => {
  try {
    const key = autosaveKey(pageId);
    const rawBackup = localStorage.getItem(key);
    if (!rawBackup) return null;
    const parsed = JSON.parse(rawBackup);
    const baseMatchesServer = typeof parsed?.baseSnapshot === 'string' && parsed.baseSnapshot === loadedJson;
    if (parsed?.layoutJson && parsed.layoutJson !== loadedJson && typeof parsed.savedAt === 'number' && baseMatchesServer) {
      return { savedAt: parsed.savedAt, layoutJson: parsed.layoutJson };
    }
    localStorage.removeItem(key);
    return null;
  } catch {
    return null;
  }
};
