import { useEffect, useRef } from 'react';
import { useAppBuilderStore } from '../../appbuilder/store';

/**
 * Waits until the report is really finished before the renderer may take the PDF: every started query has answered,
 * the fonts are loaded and the pagination has not changed for a while (charts measured, tables split). A query error
 * ends it with an error instead (the PDF endpoint then answers 422).
 */

export interface ReadyOptions {
  enabled: boolean;
  signature: string;
  pages: number;
  onDone: (state: { pages: number } | { error: string }) => void;
  /** Quiet time after the last change, ms. */
  settleMs?: number;
  /** Least time after mount, ms (consumers start their queries in their first effects). */
  minMs?: number;
  timeoutMs?: number;
}

export const queriesSettled = (states: Record<string, { isLoading?: boolean; error?: unknown }>): { busy: boolean; error: string | null } => {
  let busy = false;
  let error: string | null = null;
  Object.entries(states || {}).forEach(([name, state]) => {
    if (state?.isLoading) busy = true;
    else if (state?.error && !error) error = `${name}: ${typeof state.error === 'string' ? state.error : (state.error as any)?.message || 'query failed'}`;
  });
  return { busy, error };
};

export const useReportReady = ({ enabled, signature, pages, onDone, settleMs = 700, minMs = 1200, timeoutMs = 80000 }: ReadyOptions) => {
  const lastChange = useRef(Date.now());
  const started = useRef(Date.now());
  const done = useRef(false);
  const latest = useRef({ signature, pages, onDone });
  latest.current = { signature, pages, onDone };

  useEffect(() => { lastChange.current = Date.now(); }, [signature]);

  useEffect(() => {
    if (!enabled) return undefined;
    let fontsReady = typeof document === 'undefined' || !(document as any).fonts;
    if (!fontsReady) (document as any).fonts.ready.then(() => { fontsReady = true; });
    const timer = setInterval(() => {
      if (done.current) return;
      const now = Date.now();
      const { busy, error } = queriesSettled(useAppBuilderStore.getState().queryStates as any);
      if (error) {
        done.current = true;
        latest.current.onDone({ error });
        return;
      }
      if (now - started.current > timeoutMs) {
        done.current = true;
        latest.current.onDone({ error: 'report.render.timeout' });
        return;
      }
      if (busy || !fontsReady) { lastChange.current = Math.max(lastChange.current, now - settleMs / 2); return; }
      if (now - started.current < minMs || now - lastChange.current < settleMs) return;
      done.current = true;
      latest.current.onDone({ pages: latest.current.pages });
    }, 150);
    return () => clearInterval(timer);
  }, [enabled, settleMs, minMs, timeoutMs]);
};
