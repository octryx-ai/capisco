import React from 'react';
import { Puzzle } from 'lucide-react';

/** The extension nodes a palette search matches (label, description or id). */
export const extensionMatches = (nodes, query) => {
  const q = (query || '').trim().toLowerCase();
  return nodes.filter(n => !q || `${n.label} ${n.description || ''} ${n.id}`.toLowerCase().includes(q));
};

/** Palette group of the registered extension nodes; dragging one carries its definition along. */
export default function ExtensionPaletteGroup({ nodes, query, title, onDragStart }) {
  const visible = extensionMatches(nodes, query);
  if (visible.length === 0) return null;
  return (
    <div className="wf-palette__group">
      <div className="wf-palette__group-btn" aria-hidden="true">
        <span className="wf-palette__group-label">{title}</span>
        <span className="wf-palette__group-count">{visible.length}</span>
      </div>
      <div className="wf-palette__items">
        {visible.map(node => (
          <div
            key={node.id}
            className="wf-palette__item"
            draggable
            onDragStart={event => onDragStart(event, 'extensionNode', node)}
            title={`${node.label} — ${node.description || node.id}`}
          >
            <div className="wf-palette__icon"><Puzzle className="text-node-data-600" /></div>
            <div className="wf-palette__copy">
              <div className="wf-palette__name">{node.label}</div>
              <div className="wf-palette__desc">{node.description || node.id}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
