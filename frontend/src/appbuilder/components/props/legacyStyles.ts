import type React from 'react';

/**
 * The shared look of the legacy property panels, replacing their copied labelStyle / inputStyle / hintStyle.
 * Renders like PropField with theme tokens (so dark mode works); new panels use PropField instead.
 */
export const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 'var(--apb-text-label)',
  fontWeight: 500,
  lineHeight: 1.4,
  color: 'var(--apb-heading)',
  marginBottom: 'var(--apb-space-tight)'
};

export const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: 32,
  boxSizing: 'border-box',
  padding: '5px 10px',
  fontSize: 'var(--apb-text-body)',
  lineHeight: 1.4,
  color: 'var(--apb-text)',
  background: 'var(--apb-surface)',
  border: '1px solid var(--apb-border-field)',
  borderRadius: 'var(--apb-radius)'
};

export const hintStyle: React.CSSProperties = {
  fontSize: 'var(--apb-text-meta)',
  lineHeight: 1.45,
  color: 'var(--apb-muted)',
  marginTop: 'var(--apb-space-tight)'
};

/** Spacing of one field block from the next. */
export const rowStyle: React.CSSProperties = { marginBottom: 'var(--apb-space-group)' };

/** Two or three small fields side by side (children use flex: 1). */
export const pairRowStyle: React.CSSProperties = { display: 'flex', gap: 'var(--apb-space-related)', marginBottom: 'var(--apb-space-group)' };

/** Caption over a group of fields - a section title, not shouting capitals. */
export const sectionStyle: React.CSSProperties = {
  fontSize: 'var(--apb-text-body)',
  fontWeight: 600,
  color: 'var(--apb-heading)',
  margin: 'var(--apb-space-tight) 0 var(--apb-space-related)'
};
