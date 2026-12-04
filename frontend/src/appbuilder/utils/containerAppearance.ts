import type React from 'react';

/**
 * How a container looks in the viewer (the editor keeps its own frame): plain (default), card, panel, row, list-head,
 * list-row, list-top (opens a framed list) and empty (centred empty state).
 */
export const CONTAINER_APPEARANCES = ['plain', 'card', 'panel', 'row', 'list-head', 'list-top', 'list-row', 'empty'] as const;
export type ContainerAppearance = (typeof CONTAINER_APPEARANCES)[number];

export const appearanceStyle = (appearance: string | undefined): React.CSSProperties => {
  switch (appearance) {
    case 'card':
      return {
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        padding: '24px'
      };
    case 'panel':
      return { border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius)', padding: '16px 18px' };
    case 'row':
      return { borderBottom: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 0, padding: '18px 16px' };
    case 'list-head':
      return {
        backgroundColor: 'var(--apb-surface-sunken, #f6f7f9)',
        borderBottom: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 0,
        padding: '8px 16px',
        fontSize: '12px',
        color: 'var(--apb-muted, #656c7a)'
      };
    case 'list-top':
      return {
        backgroundColor: 'var(--apb-surface-sunken, #f6f7f9)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius) var(--apb-radius) 0 0',
        padding: '8px 16px',
        fontSize: '12px',
        color: 'var(--apb-muted, #656c7a)'
      };
    case 'list-row':
      return {
        borderLeft: '1px solid var(--apb-border, #e8e9ec)',
        borderRight: '1px solid var(--apb-border, #e8e9ec)',
        borderBottom: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 0,
        padding: '18px 16px'
      };
    case 'empty':
      return { maxWidth: '600px', margin: '10px auto', padding: '32px 24px 38px', textAlign: 'center' };
    default:
      return {};
  }
};

/** "2,1,4,1.3" -> grid track list with these relative widths, or null when not usable. */
export const columnTracks = (widths: string | undefined, columns: number): string | null => {
  if (!widths) return null;
  const parts = String(widths)
    .split(',')
    .map(part => Number(part.trim()));
  if (parts.length !== columns || parts.some(n => !Number.isFinite(n) || n <= 0 || n > 100)) return null;
  return parts.map(n => `minmax(0, ${n}fr)`).join(' ');
};
