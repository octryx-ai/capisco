import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { Plug } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ConnectorNode = ({ data, isConnectable }) => {
  const { t } = useTranslation();
  const op = data.configuration?.operation || t('componentProps.workflow.connector.choose', 'Choose');
  return (
    <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-3 py-2.5 min-w-[180px] max-w-[216px]">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} />
      <div className="flex items-center gap-2 font-semibold text-xs truncate">
        <Plug size={14} className="text-node-data-600 flex-shrink-0" />
        <span className="truncate">{data.label || t('componentProps.workflow.sidebar.node.connector', 'Connector')}</span>
      </div>
      <div className="mt-2 text-[11px] font-mono truncate px-1.5 py-0.5 rounded bg-node-data-100" title={op}>{op}</div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} />
    </div>
  );
};

export default memo(ConnectorNode);
