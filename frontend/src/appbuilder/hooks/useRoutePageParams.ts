import { useLayoutEffect, useRef, useState } from 'react';
import { useAppBuilderStore } from '../store';

declare global { interface Window { appBuilderPageParams: Record<string, string>; } }

/** Install the current route context before widgets or startup queries can read it. */
export function useRoutePageParams(pageId: string | undefined, search: string): boolean {
  const scope = JSON.stringify([pageId ?? null, search]);
  const [readyScope, setReadyScope] = useState<string | null>(null);
  const previous = useRef<{ pageId: string | undefined; search: string } | null>(null);
  useLayoutEffect(() => {
    const values: Record<string, string> = {};
    new URLSearchParams(search).forEach((value, key) => { values[key] = value; });
    window.appBuilderPageParams = values;
    // A new page loads its own query definitions. Do not run the previous
    // page's definitions with the next page's parameters.
    if (previous.current && previous.current.pageId === pageId && previous.current.search !== search) {
      useAppBuilderStore.getState().invalidateByTrigger('params');
    }
    previous.current = { pageId, search };
    setReadyScope(scope);
    return () => {
      if (window.appBuilderPageParams === values) window.appBuilderPageParams = {};
    };
  }, [pageId, search, scope]);
  return readyScope === scope;
}
