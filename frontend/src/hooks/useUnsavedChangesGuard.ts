import { useContext, useEffect, useRef } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';

/**
 * Asks before unsaved work is thrown away: closing or reloading the tab gets the browser's beforeunload question, and
 * in-app navigation is held until `ask` answers by wrapping the router's navigator while there is something to lose.
 * The browser's own back button is not covered, since a BrowserRouter without a data layer cannot hold it.
 */
export function useUnsavedChangesGuard(dirty: boolean, ask: () => Promise<boolean>) {
  const { navigator } = useContext(UNSAFE_NavigationContext) as any;
  const latestAsk = useRef(ask);
  latestAsk.current = ask;

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    if (!navigator?.push) return () => window.removeEventListener('beforeunload', onBeforeUnload);
    const push = navigator.push;
    const replace = navigator.replace;
    const hold = (go: (...args: any[]) => void) => (...args: any[]) => {
      latestAsk.current().then((leave) => { if (leave) go.apply(navigator, args); });
    };
    navigator.push = hold(push);
    navigator.replace = hold(replace);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      navigator.push = push;
      navigator.replace = replace;
    };
  }, [dirty, navigator]);
}

export default useUnsavedChangesGuard;
