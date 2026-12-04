import React from 'react';

/** The save state in plain words (draft, published, unsaved). */
export const StatusPill: React.FC<{ status: { tone: string; text: string; hint?: string } }> = ({ status }) => (
  <span className={`ab-status-pill ab-status-pill--${status.tone}`} role="status" aria-live="polite" title={status.hint || undefined}>
    <span className="ab-status-pill__dot" aria-hidden="true" />
    <span className="ab-status-pill__text">{status.text}</span>
  </span>
);
