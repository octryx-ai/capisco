import React from 'react';
import ConnectorEditor from '../../ConnectorEditor';

export default function ConnectorNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <ConnectorEditor configuration={selectedNode.data?.configuration||{}} onChange={configuration=>handleNodeChange(selectedNode.id,{configuration})}/>
  );
}
