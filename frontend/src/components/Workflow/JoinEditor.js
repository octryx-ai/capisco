import React from 'react';
import JoinFields from './editor/inspector/JoinFields';

const JoinEditor = ({ node, onChange }) => {
  if (!node) return null;
  return (
    <div className="p-4 h-full overflow-auto">
      <h3 className="text-lg font-semibold mb-3">Join</h3>
      <div className="space-y-4 max-w-2xl">
        <JoinFields configuration={node.data?.configuration} onChange={configuration => onChange({ configuration })} />
      </div>
    </div>
  );
};

export default JoinEditor;
