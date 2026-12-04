import { useEffect, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]'
].join(',');

/**
 * Modal focus handling for studio dialogs:
 * - on open, focus moves into the dialog (unless something inside already has it),
 * - Tab / Shift+Tab cycle inside the dialog instead of escaping to the page behind,
 * - on close, focus returns to the element that opened the dialog.
 */
export const useFocusTrap = (ref: RefObject<HTMLElement | null>, active: boolean = true) => {
  useEffect(() => {
    if (!active) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const focusables = () => Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE) || [])
      .filter((el) => !el.closest('[hidden], [aria-hidden="true"], [inert]'));

    const frame = requestAnimationFrame(() => {
      if (!root || root.contains(document.activeElement)) return;
      const first = focusables()[0];
      (first || root).focus?.();
    });

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !root) return;
      const items = focusables();
      if (items.length === 0) { event.preventDefault(); root.focus?.(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (current === first || !root.contains(current))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (current === last || !root.contains(current))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey, true);
      // Give focus back to the opener if it still exists and nothing else took it.
      if (opener && typeof opener.focus === 'function' && document.contains(opener)
          && (!document.activeElement || document.activeElement === document.body || root?.contains(document.activeElement))) {
        opener.focus();
      }
    };
  }, [ref, active]);
};

export default useFocusTrap;
