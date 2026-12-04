import React from 'react';

export default function DecisionTableNodePanel({ ctx }) {
  const { selectedNode, setActiveTab, translate } = ctx;
  return (
    <>
      <div>
        <div className="text-xs text-gray-600 mb-2">Manage inputs/outputs and rules in the editor.</div>
        <button
          onClick={()=> setActiveTab(`decision:${selectedNode.id}`)}
          className="btn-primary btn-sm"
        >
          {translate('openEditor','Open Editor')}
        </button>
      </div>
    </>
  );
}
