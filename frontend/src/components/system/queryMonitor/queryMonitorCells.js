import React from 'react';

export const duration = (ms) => {
  if (ms === null || ms === undefined) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
};

/* A duration says slow or failed itself, as a small square badge - no tinted row. */
export const durationCell = (ms, { slow = false, failed = false } = {}) => (
  failed ? <span className="cx-badge data-management-badge--danger">{duration(ms)}</span>
    : slow ? <span className="cx-badge cx-badge--warn">{duration(ms)}</span>
      : <span style={{ fontWeight: 600, color: 'var(--apb-heading)' }}>{duration(ms)}</span>
);

export const emptyRow = (colSpan, text) => (
  <tr className="data-management-empty-row">
    <td colSpan={colSpan} className="data-management-empty"><div className="data-management-empty__text">{text}</div></td>
  </tr>
);
