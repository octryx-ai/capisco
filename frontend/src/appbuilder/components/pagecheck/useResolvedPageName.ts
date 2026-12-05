import { useEffect, useState } from 'react';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n } from '../../utils/textResolve';
import type { TFunc } from '../../../utils/translateFunction';

/**
 * The readable page name for the report head; a generic "Page 12" is replaced by the stored name or title.
 * The setter lets the check run take over the layout's own title.
 */
export const useResolvedPageName = (
  pageId: string | number,
  pageName: string,
  t: TFunc
): [string, (name: string) => void] => {
  const [resolvedPageName, setResolvedPageName] = useState<string>('');

  useEffect(() => {
    const trimmed = (pageName || '').trim();
    const looksGeneric = !trimmed || /^Page\s+\d+$/i.test(trimmed);
    if (!looksGeneric) {
      setResolvedPageName(resolveI18n(trimmed, t) || trimmed);
      return;
    }
    let active = true;
    fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${encodeURIComponent(String(pageId))}`, {
      headers: getAuthHeaders(),
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const candidate = data.name || data.title;
        if (typeof candidate === 'string' && candidate.trim()) {
          setResolvedPageName(resolveI18n(candidate.trim(), t) || candidate.trim());
        }
      })
      .catch(() => { /* fallback to pageName */ });
    return () => { active = false; };
  }, [pageId, pageName, t]);

  return [resolvedPageName, setResolvedPageName];
};
