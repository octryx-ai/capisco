import React from 'react';

export default function FunctionNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Operation</label>
          <select
            value={selectedNode.data.configuration?.operation || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, operation: e.target.value } })}
            className="input w-full"
          >
            <option value="">Choose...</option>
            <option value="TO_UPPER">TO_UPPER</option>
            <option value="TO_LOWER">TO_LOWER</option>
            <option value="TRIM">TRIM</option>
            <option value="REPLACE">REPLACE</option>
            <option value="REGEX_REPLACE">REGEX_REPLACE</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Value from (variable or path)</label>
          <input
            type="text"
            value={selectedNode.data.configuration?.inputVar || ''}
            onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, inputVar: e.target.value } })}
            placeholder={'text'}
            className="input w-full"
          />
        </div>
      </div>
      {(selectedNode.data.configuration?.operation || '').includes('REPLACE') && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pattern</label>
            <input
              type="text"
              value={selectedNode.data.configuration?.pattern || ''}
              onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, pattern: e.target.value } })}
              className="input w-full"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Replacement</label>
            <input
              type="text"
              value={selectedNode.data.configuration?.replacement || ''}
              onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, replacement: e.target.value } })}
              className="input w-full"
            />
          </div>
        </div>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Also keep the result as (optional)</label>
        <input
          type="text"
          value={selectedNode.data.configuration?.resultVar || ''}
          onChange={(e) => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data.configuration, resultVar: e.target.value } })}
          className="input w-full"
        />
      </div>
    </>
  );
}
