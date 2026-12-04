import { useEffect, useState } from 'react';

export type EditRight = 'unknown' | 'allowed' | 'denied';

/**
 * The page's edit permission as decided by the server (role, group or owner).
 * Without it the builder is not offered; when no verdict is possible the builder is not blocked.
 */
export const useEditPermission = (pageId: string | undefined, getBackendUrl: () => string, getApiHeaders: () => any): EditRight => {
  const [editRight, setEditRight] = useState<EditRight>('unknown');
  useEffect(() => {
    if (!pageId) {
      setEditRight('allowed');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/permissions/mine`, {
          headers: getApiHeaders(),
          credentials: 'include'
        });
        if (!resp.ok) {
          if (!cancelled) setEditRight('allowed');
          return;
        }
        const rights = await resp.json();
        if (!cancelled) setEditRight(rights?.canEdit ? 'allowed' : 'denied');
      } catch {
        if (!cancelled) setEditRight('allowed');
      }
    })();
    return () => { cancelled = true; };
  }, [pageId, getBackendUrl, getApiHeaders]);
  return editRight;
};
