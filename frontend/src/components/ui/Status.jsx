import React from 'react';

/**
 * A state said in a word with a dot beside it: the word carries the meaning in the ordinary text
 * tone and the dot only points at it. A coloured pill would fail contrast (the house green is 3.33:1).
 */
const TONES = {
  ok:      'var(--apb-state-ok)',
  warning: '#d08700',
  danger:  '#dc2626',
  idle:    'var(--apb-muted)',
};

export const Status = ({ tone = 'ok', children }) => (
  <span className="inline-flex items-center" style={{ fontSize: '12px', color: 'var(--apb-text)' }}>
    <i aria-hidden="true" style={{
      width: '6px', height: '6px', borderRadius: '999px',
      background: TONES[tone] || TONES.idle,
      marginRight: '7px', flexShrink: 0,
    }} />
    {children}
  </span>
);

/**
 * A short technical value (identifier, key, code), monospaced because it is meant to be compared.
 * No background tint, so a table of keys does not turn into a patchwork.
 */
export const Code = ({ children }) => (
  <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '11px', color: 'var(--apb-muted)' }}>
    {children}
  </span>
);
