import React from 'react';
import { Trash2, X } from 'lucide-react';

/** Right sidebar with the properties of the selected connection. */
export default function EdgeInspector({ selectedEdge, setSelectedEdge, onEdgeDelete }) {
  return (
    <aside className="wf-inspector">
      <div className="wf-inspector__head">
        <div className="wf-inspector__head-title">
          <h3>Edge Properties</h3>
          <span className="wf-inspector__type-chip">connection</span>
        </div>
        <button type="button" onClick={() => setSelectedEdge(null)} className="wf-btn wf-btn--icon">
          <X size={14} />
        </button>
      </div>

      <div className="wf-inspector__body">
        <div className="space-y-3">
          <div>
            <label className="block mb-1">Connection</label>
            <div
              className="text-xs space-y-1 p-2 rounded border"
              style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)', color: 'var(--apb-text)' }}
            >
              <div>
                From: <code>{selectedEdge.source}</code> ({selectedEdge.sourceHandle || 'default'})
              </div>
              <div>
                To: <code>{selectedEdge.target}</code> ({selectedEdge.targetHandle || 'default'})
              </div>
            </div>
          </div>

          <div>
            <label className="block mb-1">Edge ID</label>
            <div
              className="text-xs font-mono p-2 rounded border break-all"
              style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)', color: 'var(--apb-muted)' }}
            >
              {selectedEdge.id}
            </div>
          </div>

          {/* Delete edge button */}
          <div className="pt-3 border-t" style={{ borderColor: 'var(--apb-border)' }}>
            <button type="button" onClick={() => onEdgeDelete(selectedEdge.id)} className="wf-btn wf-btn--danger w-full">
              <Trash2 size={13} />
              Delete Connection
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
