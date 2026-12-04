import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { cachedGet } from '../../utils/apiCache';

/*
 * The name of an App Builder page as stored in the page list, since the layout's settings.title is often empty.
 * There is no single-page endpoint, so it reads the small cached page list.
 */
const DESIGN_ID = '1';

export const usePageName = (pageId?: string | number | null): string => {
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [name, setName] = useState('');
  useEffect(() => {
    setName('');
    if (pageId == null || pageId === '' || pageId === 'default') return undefined;
    let active = true;
    cachedGet(`${getBackendUrl()}/api/appbuilder/v2/design/${DESIGN_ID}/pages`, getApiHeaders())
      .then((pages: any) => {
        if (!active || !Array.isArray(pages)) return;
        const page = pages.find((p) => String(p?.id) === String(pageId));
        if (page?.name) setName(String(page.name));
      })
      .catch(() => { /* the title stays the fallback */ });
    return () => { active = false; };
  }, [pageId, getBackendUrl, getApiHeaders]);
  return name;
};

export default usePageName;
