import React from 'react';
import TenantPropertyEditor from '../../TenantPropertyEditor';

export default function TenantPropertyNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <TenantPropertyEditor configuration={selectedNode.data?.configuration||{}} onChange={configuration=>handleNodeChange(selectedNode.id,{configuration})}/>
  );
}
