import React from 'react';

export default function JoinNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Join Type</label>
          <select
            value={selectedNode.data.configuration?.joinType || 'INNER'}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, joinType: e.target.value } })}
            className="input w-full"
          >
            <option>INNER</option>
            <option>LEFT</option>
            <option>RIGHT</option>
            <option>FULL</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Left Key</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.leftKey || ''}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, leftKey: e.target.value } })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Right Key</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.rightKey || ''}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, rightKey: e.target.value } })}
            className="input w-full"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Left Alias</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.leftAlias || ''}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, leftAlias: e.target.value } })}
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Right Alias</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.rightAlias || ''}
            onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, rightAlias: e.target.value } })}
            className="input w-full"
          />
        </div>
      </div>
    </>
  );
}
