import React from 'react';
import NestedNodeSettings, { defaultsOf } from './NestedNodeSettings';

export default function BatchNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  const source = selectedNode.data?.configuration?.source || {};
  const setSource = patch => handleNodeChange(selectedNode.id, {
    configuration: { ...selectedNode.data?.configuration, source: { ...source, nodeType: source.nodeType || 'dataQueryNode', ...patch } }
  });
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Loads one page at a time instead of everything at once. In the page loader you can use ${'{'}offset{'}'}, ${'{'}pageSize{'}'} and ${'{'}
        pageNumber{'}'}. After each page the progress is available as a variable, so the workflow can store it and resume later via the start offset.
      </p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="batch-type">Loads a page with *</label>
        <select
          id="batch-type"
          value={source.nodeType || 'dataQueryNode'}
          onChange={e => setSource({ nodeType: e.target.value, configuration: defaultsOf(e.target.value) })}
          className="input w-full"
        >
          <option value="dataQueryNode">SQL</option>
          <option value="keyValueNode">Key-Value</option>
          <option value="httpRequestNode">HTTP Request</option>
        </select>
      </div>
      <NestedNodeSettings ctx={ctx} type={source.nodeType || 'dataQueryNode'} configuration={source.configuration}
        onChange={configuration => setSource({ configuration })} />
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
