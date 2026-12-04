import React from 'react';
import type { SummaryPart } from '../model/summary';

/** The plain-language line under the editor's title: what the tile does, where its data comes from, its state. */
export const SummaryLine: React.FC<{ parts: SummaryPart[] }> = ({ parts }) => (
  <p className="apb-we-sum">
    {parts.map((p, i) => (
      <span key={i} className="apb-we-sum__part" data-tone={p.tone}>
        {i > 0 && <span aria-hidden="true" className="apb-we-sum__dot">·</span>}
        {p.segments.map((s, j) => s.strong ? <b key={j}>{s.text}</b> : <React.Fragment key={j}>{s.text}</React.Fragment>)}
      </span>
    ))}
  </p>
);
