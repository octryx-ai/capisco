import { useLayoutEffect, useState } from 'react';
import { applySearchFilter, clearSearchFilter } from './applySearchFilter';

/**
 * Keeps the search filter applied below rootRef while the panel content
 * changes (widget panels render on their own, e.g. after loading options).
 * Returns the match count: -1 without a query, 0 when nothing matches.
 */
export function usePropsSearch(rootRef: React.RefObject<HTMLElement>, query: string): number {
  const [matches, setMatches] = useState(-1);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    if (!query.trim()) {
      clearSearchFilter(root);
      setMatches(-1);
      return undefined;
    }
    let frame = 0;
    const run = () => setMatches(applySearchFilter(root, query));
    run();
    if (typeof MutationObserver === 'undefined') return () => clearSearchFilter(root);
    // Only structural changes re-run the filter; the attributes it sets do not.
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [rootRef, query]);

  return matches;
}
