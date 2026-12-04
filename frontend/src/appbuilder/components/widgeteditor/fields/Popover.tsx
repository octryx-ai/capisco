import React, { useEffect, useRef } from 'react';

/**
 * A small panel under a slot's chip or "+" button for the field picker and chip settings.
 * Takes focus on open and closes on Escape (refocusing the opener) or an outside click.
 */
export const Popover: React.FC<{ label: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ label, onClose, children, wide }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, button, textarea, [tabindex]');
    first?.focus();
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // the dialog around must stay open: Escape closes only this panel
      e.stopPropagation();
      e.preventDefault();
      onClose();
      opener?.focus?.();
    };
    document.addEventListener('mousedown', down);
    ref.current?.addEventListener('keydown', key);
    const node = ref.current;
    return () => { document.removeEventListener('mousedown', down); node?.removeEventListener('keydown', key); };
  }, []);
  return (
    <div ref={ref} className={`apb-we-pop${wide ? ' apb-we-pop--wide' : ''}`} role="dialog" aria-label={label}>
      {children}
    </div>
  );
};
