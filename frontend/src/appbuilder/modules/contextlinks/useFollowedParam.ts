import { useEffect, useState } from 'react';
import { getPageParams } from '../../utils/textResolve';

/**
 * followParam: the links follow a page parameter instead of a selection. The page's parameters are the row the links
 * read; null while the named parameter has no value (or no parameter is followed).
 */
export const useFollowedParam = (name: unknown): Record<string, string> | null => {
  const param = typeof name === 'string' ? name.trim() : '';
  const [params, setParams] = useState<Record<string, string>>(() => ({ ...getPageParams() }));
  useEffect(() => {
    if (!param) return;
    const read = () => setParams({ ...getPageParams() });
    read();
    document.addEventListener('page-param-changed', read);
    window.addEventListener('popstate', read);
    return () => {
      document.removeEventListener('page-param-changed', read);
      window.removeEventListener('popstate', read);
    };
  }, [param]);
  return param && String(params[param] ?? '').trim() ? params : null;
};
