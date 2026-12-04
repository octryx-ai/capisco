import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Fingerprint } from 'lucide-react';

/**
 * Lets every operation through only once. New operations continue below,
 * already processed ones via the duplicate exit on the right - so the diagram
 * shows immediately what happens to repeats.
 */
const IdempotencyNode = ({ data, isConnectable }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const config = data.configuration || {};

  return (
    <div className="bg-node-control-50 text-node-control-900 border-2 border-node-control-500 rounded-md px-4 py-3 min-w-[190px]">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
      />

      <div className="flex items-center">
        <Fingerprint size={16} className="mr-2 text-node-control-700" />
        <div className="font-semibold text-sm">
          {data.label || translate('componentProps.workflow.node.idempotency.label', 'Process once')}
        </div>
      </div>

      <div className="mt-2 text-xs">
        {config.key ? (
          <div>
            <span className="font-medium">{translate('componentProps.workflow.node.idempotency.key', 'Key')}:</span>{' '}
            <span className="bg-node-control-100 px-2 py-0.5 rounded font-mono">{config.key}</span>
          </div>
        ) : (
          <div className="text-node-control-700">
            {translate('componentProps.workflow.node.idempotency.noKey', 'No key configured yet')}
          </div>
        )}
      </div>

      {/* New run: the regular path */}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 border-2 border-node-control-700"
      />

      {/* Already processed */}
      <div className="absolute -right-10 top-1/2 transform translate-x-full">
        <div className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 text-xs px-2 py-1 rounded-md mb-1 whitespace-nowrap">
          {translate('componentProps.workflow.node.idempotency.duplicate', 'Already processed')}
        </div>
        <Handle
          type="source"
          position={Position.Right}
          id="duplicate"
          isConnectable={isConnectable}
          className="w-3 h-3 bg-gray-500 border-2 border-gray-600"
        />
      </div>
    </div>
  );
};

export default memo(IdempotencyNode);
