import { useEffect, useState } from 'react';
import axios from 'axios';

/**
 * The "mask personal data" switch: the state lives on the server (per user, policy-aware) and the browser only shows
 * and changes it. Masking itself happens on the server before data leaves it.
 */
export type MaskingState = { active: boolean; mandatory: boolean; defaultOn: boolean; preference: boolean | null };

export const OFF: MaskingState = { active: false, mandatory: false, defaultOn: false, preference: null };
export const MASKING_CHANGED = 'pii-masking-changed';

const api = () => `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081'}/api/privacy/me`;
const headers = () => {
  const token = localStorage.getItem('auth_token') || '';
  return { headers: { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` } };
};

let current: MaskingState = OFF;
let pending: Promise<MaskingState> | null = null;

export const fetchMaskingState = (): Promise<MaskingState> => {
  if (!pending) {
    pending = axios.get(api(), headers())
      .then(r => { current = { ...OFF, ...(r.data || {}) }; return current; })
      .catch(() => current)
      .finally(() => { pending = null; });
  }
  return pending;
};

/**
 * Switches masking. Data already on the screen was read under the old setting, so the page is reloaded: with
 * masking switched on, no unmasked value may stay visible.
 */
export const setMasking = async (masked: boolean, reload: () => void = () => window.location.reload()): Promise<MaskingState> => {
  const r = await axios.put(api(), { masked }, headers());
  current = { ...OFF, ...(r.data || {}) };
  document.dispatchEvent(new CustomEvent(MASKING_CHANGED, { detail: current }));
  reload();
  return current;
};

export const useMaskingState = (enabled = true): MaskingState => {
  const [state, setState] = useState<MaskingState>(current);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    fetchMaskingState().then(s => { if (alive) setState(s); });
    const changed = (e: Event) => setState((e as CustomEvent).detail || current);
    document.addEventListener(MASKING_CHANGED, changed);
    return () => { alive = false; document.removeEventListener(MASKING_CHANGED, changed); };
  }, [enabled]);
  return state;
};
