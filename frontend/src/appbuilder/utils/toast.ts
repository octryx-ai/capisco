/**
 * A short message at the top edge, replacing window.alert(), which blocks and is sometimes hidden in embedded views.
 * Stateless and context-free, so callbacks outside React (e.g. AG Grid handlers) can call it.
 */
export type ToastKind = 'info' | 'success' | 'warning' | 'error';

const COLORS: Record<ToastKind, string> = {
  success: '#10b981',
  error: '#c02f2f',
  warning: '#a2670f',
  info: '#3a6bbd'
};

export const showToast = (text: string, kind: ToastKind = 'info', durationMs = 5000): void => {
  if (typeof document === 'undefined') return;
  const box = document.createElement('div');
  box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.style.cssText = [
    'position:fixed', 'top:20px', 'right:20px', 'padding:12px 18px',
    'border-radius:8px', 'color:white', 'font-size:13px',
    'font-family:system-ui,-apple-system,sans-serif',
    'box-shadow:0 4px 12px rgba(0,0,0,0.15)', 'z-index:10000', 'max-width:420px'
  ].join(';');
  box.style.backgroundColor = COLORS[kind] || COLORS.info;
  box.textContent = text;
  document.body.appendChild(box);
  window.setTimeout(() => {
    if (box.parentNode) box.parentNode.removeChild(box);
  }, durationMs);
};
