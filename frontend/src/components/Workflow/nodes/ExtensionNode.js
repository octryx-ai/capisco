import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { Puzzle } from 'lucide-react';

/** Canvas node "extensionNode": a node type registered by the core or a module, shown with its type id. */
const ExtensionNode = ({ data, isConnectable }) => (
  <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-4 py-3 min-w-[200px]">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} />
    <div className="flex items-center gap-2">
      <Puzzle size={16} />
      {data.label || data.extensionType}
    </div>
    <div className="mt-2 text-xs font-mono">{data.extensionType}</div>
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} />
  </div>
);

export default memo(ExtensionNode);
