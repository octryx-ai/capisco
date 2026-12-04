import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Layers } from 'lucide-react';

/**
 * Processes large amounts page by page. The body hangs off the output on the
 * right
 * ("batch-body") and runs per entry; below it continues once everything
 * has been processed.
 */
const BatchNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};
  const source = config.source || {};

  return (
    <div className="bg-node-control-50 text-node-control-900 border-2 border-node-control-500 rounded-md px-4 py-3 min-w-[200px]">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700" />

      <div className="flex items-center">
        <Layers size={16} className="mr-2 text-node-control-700" />
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.batch.label', 'Batch')}</div>
      </div>

      <div className="mt-2 text-xs space-y-1">
        <div>
          <span className="font-medium">{translate('componentProps.workflow.node.batch.pageSize', 'Page size')}:</span>{' '}
          <span className="bg-node-control-100 px-1.5 py-0.5 rounded">{config.pageSize || 100}</span>
        </div>
        {source.nodeType && (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.batch.source', 'Source')}:</span>{' '}
            <span className="bg-node-control-100 px-1.5 py-0.5 rounded">{source.nodeType}</span>
          </div>
        )}
      </div>

      {/* Body per entry */}
      <div className="absolute -right-10 top-1/2 transform translate-x-full">
        <div
          className="bg-node-control-100 text-node-control-800 dark:bg-node-control-900/30 dark:text-node-control-300 text-xs px-2 py-1 rounded-md mb-1
          whitespace-nowrap"
        >
          {translate('componentProps.workflow.node.batch.body', 'Per entry')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="batch-body"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
        />
      </div>

      {/* Continue once everything has been processed */}
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700" />
    </div>
  );
};

export default memo(BatchNode);
