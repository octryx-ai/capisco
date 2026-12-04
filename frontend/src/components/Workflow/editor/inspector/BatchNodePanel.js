import React from 'react';

export default function BatchNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Loads one page at a time instead of everything at once. In the source configuration you can use ${'{'}offset{'}'}, ${'{'}pageSize{'}'} and ${'{'}
        pageNumber{'}'}. After each page the progress is available as a variable, so the workflow can store it and resume later via the start offset.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Source node type *</label>
        <select
          value={selectedNode.data?.configuration?.source?.nodeType || 'dataQueryNode'}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: { ...selectedNode.data?.configuration, source: { ...(selectedNode.data?.configuration?.source || {}), nodeType: e.target.value } }
            })
          }
          className="input w-full"
        >
          <option value="dataQueryNode">SQL</option>
          <option value="keyValueNode">Key-Value</option>
          <option value="httpRequestNode">HTTP Request</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Source configuration (JSON)</label>
        <textarea
          value={JSON.stringify(selectedNode.data?.configuration?.source?.configuration || {}, null, 2)}
          onChange={e => {
            try {
              const parsed = JSON.parse(e.target.value);
              handleNodeChange(selectedNode.id, {
                configuration: { ...selectedNode.data?.configuration, source: { ...(selectedNode.data?.configuration?.source || {}), configuration: parsed } }
              });
            } catch (err) {
              // only take it over once it is valid JSON
            }
          }}
          rows={6}
          className="input w-full font-mono"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Page size</label>
          <input
            type="number"
            value={selectedNode.data?.configuration?.pageSize ?? 100}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, pageSize: Number(e.target.value) } })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Max pages</label>
          <input
            type="number"
            value={selectedNode.data?.configuration?.maxPages ?? 1000}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, maxPages: Number(e.target.value) } })}
            className="input w-full"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Start offset (resume point)</label>
          <input
            type="text"
            value={selectedNode.data?.configuration?.startOffset ?? 0}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, startOffset: e.target.value } })}
            className="input w-full font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Items path</label>
          <input
            type="text"
            value={selectedNode.data?.configuration?.itemsPath || 'data'}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, itemsPath: e.target.value } })}
            className="input w-full font-mono"
          />
        </div>
      </div>
    </div>
  );
}
