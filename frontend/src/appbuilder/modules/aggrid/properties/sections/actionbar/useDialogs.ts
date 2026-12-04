import { useEffect, useState } from 'react';
import { getAuthHeaders, getBackendUrl } from '../../../../../utils/backend';

export interface DialogOption { id: number; name: string; purpose: string }

/**
 * The dialogs from the dialog management, so an author picks one instead of
 * typing a number (a mistyped number would only be noticed by the business
 * user). Without the list the selects just stay empty.
 */
export function useDialogs(): DialogOption[] {
  const [dialogs, setDialogs] = useState<DialogOption[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(`${getBackendUrl()}/api/appbuilder/dialogs`, { headers: getAuthHeaders(true), credentials: 'include' });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!cancelled && Array.isArray(data)) setDialogs(data);
      } catch {
        /* without the list the field stays empty - no reason to disturb the editor */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return dialogs;
}
