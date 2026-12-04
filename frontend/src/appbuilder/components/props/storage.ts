/**
 * Per-viewer conveniences of the properties panel (open sections, panel width).
 *
 * Browser storage can be missing or throw (private window, blocked site data,
 * quota): every access is guarded and the panel works without it - it only
 * forgets what the viewer had open.
 */
const PREFIX = 'apb.props.';

export function readStored(key: string): string | null {
  try {
    return window.localStorage?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    window.localStorage?.setItem(PREFIX + key, value);
  } catch {
    /* storage unavailable: nothing to remember, nothing breaks */
  }
}
