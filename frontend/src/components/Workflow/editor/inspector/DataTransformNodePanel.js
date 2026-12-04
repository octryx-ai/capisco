import React from 'react';

export default function DataTransformNodePanel({ ctx }) {
  const { selectedNode, setActiveTab } = ctx;
  return (
    <>
      <div className="text-xs text-gray-600 mb-2">Configure transformations in the editor.</div>
      <button onClick={()=> setActiveTab(`transform:${selectedNode.id}`)} className="btn-primary btn-sm">Open Editor</button>
    </>
  );
}
