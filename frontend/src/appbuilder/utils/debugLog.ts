/**
 * Central debug log of the AppBuilder: a ring buffer + an event for the
 * editor console. Sources: page queries (duration/rows/errors),
 * event actions, binding errors and workflow calls.
 */

export type DebugSeverity = 'info' | 'warn' | 'error';
export type DebugSource = 'query' | 'event' | 'binding' | 'workflow';

export interface DebugEntry {
  id: number;
  ts: number;
  severity: DebugSeverity;
  source: DebugSource;
  title: string;      // e.g. "Query customers" / "Action runWorkflow" / binding expression
  detail?: string;    // error message, duration, rows etc.
  durationMs?: number;
}

const MAX_ENTRIES = 300;
let seq = 0;
const entries: DebugEntry[] = [];

export const debugLog = (
  severity: DebugSeverity,
  source: DebugSource,
  title: string,
  detail?: string,
  durationMs?: number
): void => {
  entries.push({ id: ++seq, ts: Date.now(), severity, source, title, detail, durationMs });
  if (entries.length > MAX_ENTRIES) entries.shift();
  document.dispatchEvent(new CustomEvent('appbuilder-debug-log'));
};

export const getDebugEntries = (): DebugEntry[] => [...entries];
export const clearDebugEntries = (): void => {
  entries.length = 0;
  document.dispatchEvent(new CustomEvent('appbuilder-debug-log'));
};

// Dedupe for binding errors (the same expression at most every 5 s)
const lastBindingError = new Map<string, number>();
export const debugBindingError = (expr: string, message: string): void => {
  const now = Date.now();
  const last = lastBindingError.get(expr) || 0;
  if (now - last < 5000) return;
  lastBindingError.set(expr, now);
  debugLog('error', 'binding', expr, message);
};
