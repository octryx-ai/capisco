import React, { useEffect, useId, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { MARKS, VizTheme } from './theme';

export interface ChartMenuItem {
  id: string;
  label: string;
  onSelect: () => void | Promise<void>;
}

/**
 * The chart frame's menu (export and similar): a quiet header button with a small list, operated with Enter/Space,
 * arrows and Escape. A failing action shows its message in the menu instead of throwing into the page.
 */
export const ChartMenu: React.FC<{ theme: VizTheme; label: string; items: ChartMenuItem[] }> = ({ theme, label, items }) => {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!listRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    // focus the first entry
    const first = listRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    first?.focus();
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const entries = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);
    const at = entries.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); entries[(at + 1) % entries.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); entries[(at - 1 + entries.length) % entries.length]?.focus(); }
  };

  const run = async (item: ChartMenuItem) => {
    setMessage(null);
    try {
      await item.onSelect();
      close();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={label}
        aria-label={label}
        onClick={() => { setMessage(null); setOpen((v) => !v); }}
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          minHeight: MARKS.hitTarget, minWidth: MARKS.hitTarget, padding: '4px 6px',
          color: theme.ink.secondary, background: 'transparent',
          border: `1px solid ${theme.grid}`, borderRadius: 'var(--apb-radius-sm)', cursor: 'pointer'
        }}
      >
        <Download size={13} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={listRef}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          style={{
            position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 20, minWidth: 180,
            background: theme.surface, color: theme.ink.primary,
            border: `1px solid ${theme.grid}`, borderRadius: 'var(--apb-radius-sm)',
            boxShadow: '0 6px 18px rgba(0,0,0,0.14)', padding: 4, fontFamily: MARKS.fontFamily
          }}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              data-menu-item={item.id}
              onClick={() => void run(item)}
              style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', fontSize: '12px',
                minHeight: MARKS.hitTarget, color: theme.ink.primary, background: 'transparent', border: 'none',
                borderRadius: 'var(--apb-radius-sm)', cursor: 'pointer', fontFamily: 'inherit'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = theme.plane; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              {item.label}
            </button>
          ))}
          {message && (
            <div role="alert" style={{ padding: '6px 10px', fontSize: '11px', color: theme.ink.secondary, borderTop: `1px solid ${theme.grid}` }}>
              {message}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ChartMenu;
