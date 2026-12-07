import React from 'react';
import JoinFields from './JoinFields';

export default function JoinNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  return (
    <JoinFields configuration={selectedNode.data.configuration} translate={translate}
      onChange={configuration => handleNodeChange(selectedNode.id, { configuration })} />
  );
}
