import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HelpState } from './HelpState';

const KEY = 'apb-help-open';
const remembered = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = (open: boolean) => { try { sessionStorage.setItem(KEY, open ? '1' : '0'); } catch { /* private window */ } };

/**
 * Whether the help panel is open - held by the layout, so it survives every
 * route change inside it, and for the tab, so it survives a reload.
 */
export function HelpProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(remembered);
  const trigger = useRef<HTMLElement | null>(null);
  const set = useCallback((next: boolean) => { setOpen(next); remember(next); }, []);
  const close = useCallback(() => {
    set(false);
    // Back to where the reader came from, not to the top of the document.
    requestAnimationFrame(() => trigger.current?.focus?.());
  }, [set]);
  // Lets page chrome that floats in the corner (the Builder's edit button)
  // step aside instead of sitting on top of the panel.
  useEffect(() => {
    const root = document.documentElement;
    if (open) root.setAttribute('data-help-open', '');
    else root.removeAttribute('data-help-open');
    return () => root.removeAttribute('data-help-open');
  }, [open]);
  const value = useMemo(() => ({
    open,
    show: () => set(true),
    toggle: () => (open ? close() : set(true)),
    close,
    registerTrigger: (el: HTMLElement | null) => { trigger.current = el; },
  }), [open, set, close]);
  return <HelpState.Provider value={value}>{children}</HelpState.Provider>;
}

export default HelpProvider;
