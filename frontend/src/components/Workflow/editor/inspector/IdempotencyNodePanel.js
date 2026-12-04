import React from 'react';

export default function IdempotencyNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Lets each case pass only once. A repeated case leaves through the
        "Already processed" path instead of being handled twice.
      </p>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Key *</label>
        <input type="text"
          value={selectedNode.data?.configuration?.key || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, key: e.target.value } })}
          placeholder="${orderId}"
          className="input w-full font-mono" />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Variables are filled in with ${'{'}var{'}'}.</p>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Scope</label>
        <input type="text"
          value={selectedNode.data?.configuration?.scope || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, scope: e.target.value } })}
          placeholder="empty = workflow name"
          className="input w-full" />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Separates the key spaces of different workflows.</p>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Note</label>
        <input type="text"
          value={selectedNode.data?.configuration?.note || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, note: e.target.value } })}
          className="input w-full" />
      </div>
    </div>
  );
}
