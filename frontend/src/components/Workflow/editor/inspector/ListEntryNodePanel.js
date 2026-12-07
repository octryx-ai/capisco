import React from 'react';
import ListEntryEditor from '../../ListEntryEditor';

export default function ListEntryNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  return (
    <ListEntryEditor configuration={selectedNode.data?.configuration || {}} translate={translate}
      onChange={configuration => handleNodeChange(selectedNode.id, { configuration })} />
  );
}
