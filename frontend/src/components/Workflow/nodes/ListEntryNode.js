import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Canvas node "listEntryNode": creates, changes or ends one list entry like List Management (as the flow user). */
const ListEntryNode = ({ data, isConnectable }) => {
  const { t } = useTranslation();
  const c = data.configuration || {};
  return (
    <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-4 py-3 min-w-[200px]">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} />
      <div className="flex items-center gap-2">
        <ListPlus size={16} />
        {data.label || t('componentProps.workflow.sidebar.node.listEntry', 'List entry')}
      </div>
      <div className="mt-2 text-xs font-mono">
        {c.list ? `${c.operation || 'create'} ${c.list}` : t('componentProps.workflow.listEntry.choose', 'Choose a list')}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} />
    </div>
  );
};

export default memo(ListEntryNode);
