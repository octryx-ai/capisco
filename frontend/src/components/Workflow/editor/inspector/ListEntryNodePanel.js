import React from 'react';
import ListEntryEditor from '../../ListEntryEditor';

export default function ListEntryNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <ListEntryEditor configuration={selectedNode.data?.configuration||{}} onChange={configuration=>handleNodeChange(selectedNode.id,{configuration})}/>
  );
}
