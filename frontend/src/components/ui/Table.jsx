import React from 'react';

/**
 * A table a screen reader can read and an operator can scan: the caption names it and every header
 * cell carries its scope. No filled header row or outer border, faint row separators, hierarchy
 * carried by type.
 */
export const Table = ({ caption, children, className = '' }) => (
  <div className="overflow-x-auto" style={{
    border: '1px solid var(--apb-border)',
    borderRadius: 'var(--apb-radius)',
    background: 'var(--apb-surface)',
  }}>
    <table className={`min-w-full ${className}`} style={{ borderCollapse: 'collapse' }}>
      {/*
        * Never optional. A table without a caption gives a screen reader nothing
        * to announce it by, and on a screen with three tables that is the
        * difference between "table" and "the tenants that hold this list".
        */}
      <caption className="sr-only">{caption}</caption>
      {children}
    </table>
  </div>
);

export const THead = ({ children }) => <thead>{children}</thead>;
export const TBody = ({ children }) => <tbody>{children}</tbody>;

/**
 * A header cell that sets its own scope: small, medium weight, muted, not uppercase. Pass
 * align="right" for columns of numbers.
 */
export const TH = ({ children, align = 'left' }) => (
  <th
    scope="col"
    style={{
      textAlign: align,
      fontSize: '11px',
      fontWeight: 500,
      color: 'var(--apb-muted)',
      padding: '6px 16px 7px',
      borderBottom: '1px solid var(--apb-border)',
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </th>
);

/**
 * A body cell.
 *
 * <p>Numbers get tabular figures and the heading tone: in a tool the numbers
 * are the content, so they carry the weight rather than the labels.
 */
export const TD = ({ children, align = 'left', numeric = false, style = {} }) => (
  <td
    style={{
      textAlign: numeric ? 'right' : align,
      padding: '9px 16px',
      borderBottom: '1px solid var(--apb-border-row)',
      fontSize: '14px',
      color: numeric ? 'var(--apb-heading)' : 'var(--apb-text)',
      fontVariantNumeric: numeric ? 'tabular-nums' : undefined,
      ...style,
    }}
  >
    {children}
  </td>
);

export const TR = ({ children, onClick = undefined }) => (
  <tr
    onClick={onClick}
    className={onClick ? 'cursor-pointer' : undefined}
    style={{ transition: 'background-color .12s ease' }}
    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--apb-hover)'; }}
    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
  >
    {children}
  </tr>
);

/** The primary name of a row, with its explanation underneath. */
export const RowTitle = ({ title, description = undefined, onClick = undefined }) => (
  <div>
    {onClick
      ? <button onClick={onClick} className="text-left" style={{ color: 'var(--apb-heading)', fontWeight: 600, fontSize: '14px' }}>{title}</button>
      : <div style={{ color: 'var(--apb-heading)', fontWeight: 600, fontSize: '14px' }}>{title}</div>}
    {description && (
      <div className="line-clamp-2" title={description}
           style={{ color: 'var(--apb-muted)', fontSize: '11px', marginTop: '1px', maxWidth: '46ch' }}>
        {description}
      </div>
    )}
  </div>
);
