import React from 'react';

export default function CompensationNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Registers a cleanup action. It always runs when the workflow ends -
        also after a failure - in reverse order of registration.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Cleanup via node type *</label>
        <select
          value={selectedNode.data?.configuration?.nodeType || 'keyValueNode'}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, nodeType: e.target.value } })}
          className="input w-full"
        >
          <option value="keyValueNode">Key-Value</option>
          <option value="dataQueryNode">SQL</option>
          <option value="queueNode">Queue</option>
          <option value="httpRequestNode">HTTP Request</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Label</label>
        <input type="text"
          value={selectedNode.data?.configuration?.label || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, label: e.target.value } })}
          placeholder="Release lock"
          className="input w-full" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Configuration of that node (JSON)</label>
        <textarea
          value={JSON.stringify(selectedNode.data?.configuration?.configuration || {}, null, 2)}
          onChange={(e) => {
            try {
              const parsed = JSON.parse(e.target.value);
              handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, configuration: parsed } });
            } catch (err) {
              // incomplete input: only take it over once it is valid JSON
            }
          }}
          rows={6}
          className="input w-full font-mono" />
      </div>
    </div>
  );
}
