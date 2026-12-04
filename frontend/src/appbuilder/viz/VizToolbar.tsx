import React, { useEffect, useId, useRef } from 'react';
import type { VizTheme } from './theme';
import './vizToolbar.css';

/**
 * Building blocks of the in-canvas toolbars of the visual widgets (graph,
 * timeline range picker): a slim floating bar of line-icon buttons, segmented
 * pills, popovers with grouped switches. One look for all of them - IBM Plex,
 * hairlines, the application accent for what is on - in light and dark,
 * driven by the chart theme (CSS variables on the bar).
 */

export const VIZ_FONT = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';

/** The accent for "on" (selected segment, pressed button): the application navy, lighter in dark mode. */
export const vizAccent = (theme: Pick<VizTheme, 'mode'>): string => (theme.mode === 'dark' ? '#a9c2e6' : '#2f5ba8');

/** CSS variables of the toolbar look for this theme. */
export const vizToolbarVars = (theme: VizTheme): React.CSSProperties => ({
  ['--vtb-surface' as any]: theme.surface,
  ['--vtb-line' as any]: theme.mode === 'dark' ? 'rgba(255,255,255,.14)' : 'rgba(16,24,40,.12)',
  ['--vtb-sunk' as any]: theme.mode === 'dark' ? 'rgba(255,255,255,.06)' : 'rgba(16,24,40,.045)',
  ['--vtb-ink' as any]: theme.ink.primary,
  ['--vtb-ink2' as any]: theme.ink.secondary,
  ['--vtb-muted' as any]: theme.ink.muted,
  ['--vtb-accent' as any]: vizAccent(theme),
  ['--vtb-accent-soft' as any]: theme.mode === 'dark' ? 'rgba(169,194,230,.16)' : 'rgba(47,91,168,.10)',
  ['--vtb-shadow' as any]: theme.mode === 'dark' ? '0 6px 18px rgba(0,0,0,.45)' : '0 6px 20px rgba(16,24,40,.12), 0 1px 2px rgba(16,24,40,.06)',
  fontFamily: VIZ_FONT
});

export const ToolGroup: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => (
  <div className="apb-vtb__group" role="group" aria-label={label}>
    {children}
  </div>
);

export const ToolButton: React.FC<{
  label: string;
  onClick: () => void;
  pressed?: boolean;
  expanded?: boolean;
  children: React.ReactNode;
  action?: string;
  disabled?: boolean;
}> = ({ label, onClick, pressed, expanded, children, action, disabled }) => (
  <button
    type="button"
    className="apb-vtb__btn"
    title={label}
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={pressed === undefined ? undefined : pressed}
    aria-expanded={expanded === undefined ? undefined : expanded}
    data-viz-action={action}
  >
    {children}
  </button>
);

export interface SegmentItem<V extends string> {
  value: V;
  label: string;
  icon?: React.ReactNode;
}

/** Mutually exclusive options as one pill (icons with a tooltip, or short words). */
export function Segmented<V extends string>({
  label,
  value,
  items,
  onChange,
  iconOnly = false,
  name
}: {
  label: string;
  value: V | null;
  items: SegmentItem<V>[];
  onChange: (value: V) => void;
  iconOnly?: boolean;
  name?: string;
}) {
  return (
    <div className="apb-vtb__seg" role="radiogroup" aria-label={label} data-viz-segmented={name}>
      {items.map(item => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={value === item.value}
          title={item.label}
          aria-label={iconOnly ? item.label : undefined}
          className="apb-vtb__seg-item"
          data-value={item.value}
          onClick={() => onChange(item.value)}
          onKeyDown={event => {
            const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!offset) return;
            event.preventDefault();
            const index = items.findIndex(i => i.value === value);
            const next = items[(Math.max(0, index) + offset + items.length) % items.length];
            onChange(next.value);
            const buttons = (event.currentTarget.parentElement?.querySelectorAll('button') || []) as NodeListOf<HTMLButtonElement>;
            buttons[items.indexOf(next)]?.focus();
          }}
        >
          {item.icon}
          {!iconOnly && <span>{item.label}</span>}
        </button>
      ))}
    </div>
  );
}

/** A switch row inside a popover. */
export const SwitchRow: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void; name?: string }> = ({
  label,
  checked,
  onChange,
  name
}) => {
  const id = useId();
  return (
    <div className="apb-vtb__switch-row">
      <label htmlFor={id}>{label}</label>
      <button id={id} type="button" role="switch" aria-checked={checked} className="apb-vtb__switch" data-viz-switch={name} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </div>
  );
};

export const PopoverSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="apb-vtb__pop-section">
    <div className="apb-vtb__pop-title">{title}</div>
    {children}
  </div>
);

/**
 * A button that opens a small panel next to it. Closes on Escape, on a click
 * outside and when another popover of the same bar opens (the bar keeps the
 * open one in its state).
 */
export const ToolPopover: React.FC<{
  label: string;
  icon: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  align?: 'left' | 'right';
  placement?: 'below' | 'above';
  action?: string;
  width?: number;
  /** Shown on the button (e.g. "2" active filters). */
  badge?: string;
}> = ({ label, icon, open, onOpenChange, children, align = 'right', placement = 'below', action, width = 248, badge }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onOpenChange(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, onOpenChange]);
  return (
    <div className="apb-vtb__pop-anchor" ref={ref}>
      <button
        type="button"
        className="apb-vtb__btn"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        data-viz-action={action}
        onClick={() => onOpenChange(!open)}
      >
        {icon}
        {badge && <span className="apb-vtb__badge">{badge}</span>}
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label={label} className={`apb-vtb__pop apb-vtb__pop--${align} apb-vtb__pop--${placement}`} style={{ width }}>
          {children}
        </div>
      )}
    </div>
  );
};
