import React, { memo, useState } from 'react';
import { Handle, Position } from 'reactflow';
import { BarChart3, X } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const AggregatorNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const cfg = data.configuration || {};
  const aggs = Array.isArray(cfg.aggregations) ? cfg.aggregations : [];
  const groupBy = cfg.groupBy || [];

  const openEditor = () => data.onOpenEditor && data.onOpenEditor(id, 'aggregator');

  return (
    <div
      className="bg-node-data-100 dark:bg-node-data-900/30 text-node-data-800 dark:text-node-data-200 border-2 border-node-data-500 dark:border-node-data-600
        rounded-md px-4 py-3 min-w-[220px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <BarChart3 size={16} className="mr-2 text-node-data-700 dark:text-node-data-300" />
          <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.aggregator.label', 'Aggregator')}</div>
        </div>
        {showDeleteButton && (
          <button
            onClick={() => data.onDelete && data.onDelete(id)}
            className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600"
            title={translate('componentProps.workflow.node.delete', 'Delete node')}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="mt-2 text-xs space-y-1">
        <div className="text-gray-700 dark:text-gray-300">
          {aggs.length} aggregations{groupBy?.length ? ` • group by ${groupBy.join(',')}` : ''}
        </div>
        <div className="flex justify-end">
          <button
            onClick={openEditor}
            className="px-2 py-1 bg-node-data-100 dark:bg-node-data-800/50 text-node-data-800 dark:text-node-data-200 rounded text-xs hover:bg-node-data-200"
          >
            {translate('componentProps.workflow.node.openEditor', 'Open Editor')}
          </button>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-data-600 dark:bg-node-data-500 border-2 border-node-data-700 dark:border-node-data-600"
      />
    </div>
  );
};

export default memo(AggregatorNode);
